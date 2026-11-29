// 방 하나 = 친구 4명의 한 세션. 로비, 설정, 판 진행, 점수 합산, 최종 순위.
import { Room, type Client } from "@colyseus/core";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  MAX_PLAYERS,
  MINIGAMES,
  PHASE_MS,
  PLAYER_COLORS,
  RECONNECT_SECONDS,
  ROUND_OPTIONS,
  getMinigameInfo,
  sanitizeNickname,
  type ClientMessages,
  type JoinOptions,
  type Phase,
} from "@party/shared";
import { PartyState, Player } from "./schema.ts";
import { randomRoomName, removeRoom, reportRoom } from "../core/registry.ts";
import { Chat } from "../core/chat.ts";
import { buildSchedule, assignTeams, pickSolo } from "../core/schedule.ts";
import { pointsForRound, rankStandings, roundTopIds, compareStandings, type Standing } from "../core/scoring.ts";
import type { Minigame, MinigameContext } from "../minigames/Minigame.ts";
import { MINIGAME_FACTORIES } from "../minigames/registry.ts";

const TICK_MS = 1000 / 30;
const TAP_LIMIT_PER_SEC = 15;
/** 늦게 도착한 탭을 폰이 보낸 시각으로 앞당겨 주는 한도 (네트워크 지연 보정) */
const MAX_LAG_COMP_MS = 250;
const BOT_NAMES = ["봇 토끼", "봇 거북", "봇 여우", "봇 곰"];

const usedCodes = new Set<string>();

function generateCode(): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = "";
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    if (!usedCodes.has(code)) return code;
  }
  throw new Error("방 코드를 만들 수 없습니다");
}

export class PartyRoom extends Room<PartyState> {
  // 재접속 대기 자리도 정원에 포함되므로 넉넉히. 실제 인원 제한(4명)은 onJoin에서
  maxClients = MAX_PLAYERS * 2;

  private joinCounter = 0;
  /** 연결(sessionId) → 플레이어 id. 같은 닉네임으로 다시 들어오면 연결만 바뀌고 플레이어는 그대로 */
  private sid2pid = new Map<string, string>();
  /** 재접속 대기 중인 연결 */
  private pending = new Map<string, { reject: Function }>();
  private schedule: string[] = [];
  private minigame: Minigame | null = null;
  /** 연습 라운지에서 돌아가는 연습용 미니게임 (점수 없음) */
  private practice: Minigame | null = null;
  private chat!: Chat;
  private practiceOutSince = 0;
  private roundCtx: Omit<MinigameContext, "state" | "now" | "sendTo"> | null = null;
  private lastSoloId: string | null = null;
  private tapTimes = new Map<string, number[]>();

  onCreate(options?: { roomName?: string }) {
    this.roomId = generateCode();
    usedCodes.add(this.roomId);
    this.setState(new PartyState());
    this.state.code = this.roomId;
    const wanted = String(options?.roomName ?? "").replace(/\s+/g, " ").trim().slice(0, 16);
    this.state.name = wanted || randomRoomName();
    this.chat = new Chat(this);
    this.onMessage("chat", (client, msg: { text?: string }) => {
      const p = this.state.players.get(this.pid(client));
      if (p) this.chat.post(client, p.nickname, msg?.text);
    });
    this.report();
    this.state.settings.minigames.push(...MINIGAMES.map((m) => m.id));

    this.onMessage("ping", (client, msg: ClientMessages["ping"]) => {
      client.send("pong", { t: msg?.t ?? 0, server: Date.now() });
    });
    this.onMessage("setProfile", (client, msg: ClientMessages["setProfile"]) => this.handleProfile(client, msg));
    this.onMessage("ready", (client, msg: ClientMessages["ready"]) => {
      const p = this.state.players.get(this.pid(client));
      if (p && this.state.phase === "lobby") p.ready = !!msg?.ready;
    });
    this.onMessage("settings", (client, msg: ClientMessages["settings"]) => this.handleSettings(client, msg));
    this.onMessage("start", (client) => this.handleStart(client));
    this.onMessage("tap", (client, msg: ClientMessages["tap"]) => this.handleTap(this.pid(client), msg?.at));
    this.onMessage("move", (client, msg: ClientMessages["move"]) => {
      const mg = this.active();
      if (!mg) return;
      const x = Number(msg?.x);
      const z = Number(msg?.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      mg.onInput(this.pid(client), { type: "move", x, z });
    });
    this.onMessage("action", (client, msg: ClientMessages["action"]) => {
      this.active()?.onInput(this.pid(client), { type: "action", kind: msg?.kind === "b" ? "b" : "a" });
    });
    this.onMessage("vote", (client, msg: ClientMessages["vote"]) => {
      if (typeof msg?.target === "string") this.active()?.onInput(this.pid(client), { type: "vote", target: msg.target });
    });
    this.onMessage("askSecret", (client) => {
      this.active()?.onInput(this.pid(client), { type: "askSecret" });
    });
    this.onMessage("practiceReady", (client, msg: ClientMessages["practiceReady"]) => {
      const p = this.state.players.get(this.pid(client));
      if (p && this.state.phase === "practice") p.practiceReady = !!msg?.ready;
    });
    this.onMessage("kick", (client, msg: ClientMessages["kick"]) => this.handleKick(client, msg));
    this.onMessage("addBot", (client) => this.handleAddBot(client));
    this.onMessage("removeBot", (client, msg: ClientMessages["removeBot"]) => this.handleRemoveBot(client, msg));
    this.onMessage("backToLobby", (client) => this.handleBackToLobby(client));
    this.onMessage("abortGame", (client) => {
      if (!this.isHost(client) || this.state.phase === "lobby") return;
      console.log(`[room ${this.roomId}] 방장이 게임 중단`);
      this.chat.system("방장이 게임을 중단했어요");
      this.returnToLobby();
    });

    this.setSimulationInterval((dt) => this.update(dt), TICK_MS);
    // 상태 전송도 30회/초 (기본 20회)로 해서 남의 움직임이 더 부드럽게
    this.setPatchRate(1000 / 30);
    console.log(`[room ${this.roomId}] 생성`);
  }

  /** 이 연결이 조종하는 플레이어 id */
  private pid(client: Client) {
    return this.sid2pid.get(client.sessionId) ?? client.sessionId;
  }

  onJoin(client: Client, options: JoinOptions) {
    const nickname = sanitizeNickname(options?.nickname);
    // 같은 닉네임이 이미 있으면 같은 사람으로 보고 그 자리로 복귀 (점수, 방장 그대로).
    // 이전 연결이 아직 살아 있는 것처럼 보여도(폰이 백그라운드에서 돌아온 직후 등) 새 연결이 자리를 가져감
    const same = [...this.state.players.values()].find((p) => !p.isBot && p.nickname === nickname);
    if (same) {
      const oldSid = same.sid;
      this.sid2pid.delete(oldSid);
      this.pending.get(oldSid)?.reject(new Error("taken over"));
      this.pending.delete(oldSid);
      const oldClient = this.clients.find((c) => c.sessionId === oldSid);
      if (oldClient && oldClient !== client) oldClient.leave(4011);
      same.sid = client.sessionId;
      same.connected = true;
      this.sid2pid.set(client.sessionId, same.id);
      if (!this.state.hostId) this.setHost(same.id);
      console.log(`[room ${this.roomId}] 같은 닉네임으로 복귀: ${nickname}`);
      this.chat.sendHistory(client);
      return;
    }
    if (this.state.phase !== "lobby") throw new Error("이미 게임이 진행 중인 방입니다");
    if (this.state.players.size >= MAX_PLAYERS) throw new Error(`방이 가득 찼습니다 (최대 ${MAX_PLAYERS}명)`);

    const p = new Player();
    p.id = client.sessionId;
    p.sid = client.sessionId;
    this.sid2pid.set(client.sessionId, p.id);
    p.nickname = nickname;
    p.color = this.freeColor(options?.color);
    p.joinOrder = this.joinCounter++;
    this.state.players.set(p.id, p);
    if (!this.state.hostId) this.setHost(p.id);
    this.updateLock();
    console.log(`[room ${this.roomId}] 입장: ${p.nickname} (${this.state.players.size}명)`);
    this.chat.sendHistory(client);
    this.chat.system(`${p.nickname} 님이 들어왔어요`);
  }

  async onLeave(client: Client, consented: boolean) {
    console.log(`[room ${this.roomId}] 연결 끊김 ${client.sessionId} consented=${consented}`);
    const id = this.sid2pid.get(client.sessionId);
    const p = id ? this.state.players.get(id) : undefined;
    // 같은 닉네임으로 이미 다른 연결이 자리를 가져갔으면 무시
    if (!p || p.sid !== client.sessionId) return;
    p.connected = false;
    if (!consented) {
      const rec = this.allowReconnection(client, RECONNECT_SECONDS);
      this.pending.set(client.sessionId, rec);
      try {
        await rec;
        p.connected = true;
        console.log(`[room ${this.roomId}] 재접속: ${p.nickname}`);
        this.chat.sendHistory(client);
        return;
      } catch (e) {
        // 시간 안에 안 돌아왔거나, 같은 닉네임으로 다른 곳에서 들어옴
        console.log(`[room ${this.roomId}] 재접속 대기 끝: ${p.nickname} (${e instanceof Error ? e.message : String(e)})`);
      } finally {
        this.pending.delete(client.sessionId);
      }
      if (p.sid !== client.sessionId) return;
    }
    this.sid2pid.delete(client.sessionId);
    this.dropPlayer(p);
  }

  onDispose() {
    removeRoom(this.roomId);
    usedCodes.delete(this.roomId);
    console.log(`[room ${this.roomId}] 닫힘`);
  }

  // ---------------------------------------------------------------- 로비

  private handleProfile(client: Client, msg: ClientMessages["setProfile"]) {
    const p = this.state.players.get(this.pid(client));
    if (!p || this.state.phase !== "lobby") return;
    if (msg?.nickname !== undefined) p.nickname = sanitizeNickname(msg.nickname);
    if (msg?.color !== undefined && this.isColorFree(msg.color, p.id)) p.color = msg.color;
  }

  private handleSettings(client: Client, msg: ClientMessages["settings"]) {
    if (!this.isHost(client) || this.state.phase !== "lobby" || !msg) return;
    const s = this.state.settings;
    if (msg.rounds !== undefined && (ROUND_OPTIONS as readonly number[]).includes(msg.rounds)) s.rounds = msg.rounds;
    if (msg.randomGames !== undefined) s.randomGames = !!msg.randomGames;
    if (msg.doubleLast !== undefined) s.doubleLast = !!msg.doubleLast;
    if (Array.isArray(msg.minigames)) {
      const valid = msg.minigames.filter((id) => getMinigameInfo(id));
      s.minigames.clear();
      s.minigames.push(...valid);
    }
  }

  private handleAddBot(client: Client) {
    if (!this.isHost(client) || this.state.phase !== "lobby") return;
    if (this.state.players.size >= MAX_PLAYERS) return;
    const p = new Player();
    p.id = `bot-${Math.random().toString(36).slice(2, 8)}`;
    const used = new Set([...this.state.players.values()].map((x) => x.nickname));
    p.nickname = BOT_NAMES.find((n) => !used.has(n)) ?? "봇";
    p.color = this.freeColor();
    p.isBot = true;
    p.ready = true;
    p.joinOrder = this.joinCounter++;
    this.state.players.set(p.id, p);
    this.updateLock();
  }

  /** 방장이 다른 사람(끊긴 사람 포함)을 내보냄 */
  private handleKick(client: Client, msg: ClientMessages["kick"]) {
    if (!this.isHost(client)) return;
    const p = this.state.players.get(msg?.id);
    if (!p || p.isBot || p.id === this.state.hostId) return;
    const sid = p.sid;
    this.sid2pid.delete(sid);
    this.pending.get(sid)?.reject(new Error("kicked"));
    this.pending.delete(sid);
    this.clients.find((c) => c.sessionId === sid)?.leave(4012);
    p.sid = "";
    p.connected = false;
    if (this.state.phase === "lobby") {
      this.state.players.delete(p.id);
    } // 게임 중이면 판이 끝날 때까지 자리만 두고(끊김 처리), 로비로 돌아갈 때 정리됨
    console.log(`[room ${this.roomId}] 내보냄: ${p.nickname}`);
  }

  private handleRemoveBot(client: Client, msg: ClientMessages["removeBot"]) {
    if (!this.isHost(client) || this.state.phase !== "lobby") return;
    const p = this.state.players.get(msg?.id);
    if (p?.isBot) {
      this.state.players.delete(p.id);
      this.updateLock();
    }
  }

  private handleStart(client: Client) {
    if (!this.isHost(client) || this.state.phase !== "lobby") return;
    const players = this.orderedPlayers();
    const notReady = players.filter((p) => !p.isHost && !p.ready && p.connected);
    if (notReady.length > 0) {
      client.send("error", { message: `아직 준비 안 된 사람: ${notReady.map((p) => p.nickname).join(", ")}` });
      return;
    }
    const s = this.state.settings;
    const chosen = s.randomGames ? MINIGAMES.map((m) => m.id) : [...s.minigames];
    const pool = chosen.filter((id) => (getMinigameInfo(id)?.minPlayers ?? 99) <= players.length);
    if (pool.length === 0) {
      client.send("error", { message: "지금 인원으로 할 수 있는 미니게임이 없어요. 미니게임을 더 고르거나 봇을 추가하세요." });
      return;
    }

    this.schedule = buildSchedule(pool, s.rounds);
    this.lastSoloId = null;
    for (const p of players) {
      p.total = 0;
      p.firsts = 0;
      p.lastRound = 0;
      p.roundPoints = 0;
      p.rank = 0;
    }
    this.state.ranking.clear();
    this.state.totalRounds = this.schedule.length;
    this.state.round = 0;
    console.log(`[room ${this.roomId}] 시작: ${this.schedule.join(", ")}`);
    this.beginRound();
  }

  private handleBackToLobby(client: Client) {
    if (!this.isHost(client) || this.state.phase !== "final") return;
    this.returnToLobby();
  }

  /** 대기실로 돌아가기 (게임이 끝났거나 중단했을 때) */
  private returnToLobby() {
    this.minigame = null;
    this.practice = null;
    this.resetGameState();
    for (const p of this.state.players.values()) {
      p.total = 0;
      p.firsts = 0;
      p.lastRound = 0;
      p.roundPoints = 0;
      p.practiceReady = false;
      p.ready = p.isBot;
      p.rank = 0;
      p.team = -1;
      p.role = "";
      p.value = 0;
    }
    // 끊긴 채 남아 있던 사람은 로비로 돌아갈 때 정리
    // (재접속을 기다리는 중인 사람은 남겨 둠)
    for (const p of [...this.state.players.values()]) {
      if (!p.connected && !p.isBot && !this.pending.has(p.sid)) this.state.players.delete(p.id);
    }
    this.state.ranking.clear();
    this.state.round = 0;
    this.state.gameId = "";
    this.setPhase("lobby", 0);
    this.updateLock();
  }

  // ---------------------------------------------------------------- 판 진행

  private beginRound() {
    this.state.round++;
    const gameId = this.schedule[this.state.round - 1];
    const info = getMinigameInfo(gameId)!;
    const players = this.orderedPlayers();
    const ids = players.map((p) => p.id);
    const ranked = [...players].sort((a, b) => compareStandings(this.standing(a), this.standing(b)) || a.joinOrder - b.joinOrder).map((p) => p.id);

    for (const p of players) {
      p.team = -1;
      p.role = "";
      p.value = 0;
      p.roundPoints = 0;
      p.x = 0;
      p.y = 0;
      p.z = 0;
      p.rot = 0;
      p.stun = false;
      p.flag = "";
      p.react = 0;
    }
    this.state.items.clear();
    this.state.cue = "";
    this.state.gameData = "";
    this.state.gameT0 = 0;

    let teams: [string[], string[]] | undefined;
    let solo: string | undefined;
    let trio: string[] | undefined;
    if (info.mode === "2v2") {
      teams = assignTeams(ranked);
      teams.forEach((team, i) => team.forEach((id) => (this.state.players.get(id)!.team = i)));
    } else if (info.mode === "1v3") {
      solo = pickSolo(ranked, this.lastSoloId);
      trio = ids.filter((id) => id !== solo);
      this.lastSoloId = solo;
      this.state.players.get(solo)!.role = "solo";
      trio.forEach((id) => (this.state.players.get(id)!.role = "trio"));
    }

    this.roundCtx = { players: ids, bots: players.filter((p) => p.isBot).map((p) => p.id), teams, solo, trio };
    this.state.gameId = gameId;
    this.state.doubleRound = this.state.settings.doubleLast && this.state.round === this.state.totalRounds;
    this.state.gameText = "";
    this.minigame = null;
    // 연습 라운지: 설명을 보며 연습 플레이, 모두 준비완료를 누르면 진짜 시작
    for (const p of players) p.practiceReady = p.isBot;
    this.startPractice();
    this.setPhase("practice", PHASE_MS.practice);
  }

  /** 지금 입력을 받을 미니게임 */
  private active(): Minigame | null {
    if (this.state.phase === "playing") return this.minigame;
    if (this.state.phase === "practice") return this.practice;
    return null;
  }

  private makeMinigame(): Minigame {
    return MINIGAME_FACTORIES[this.state.gameId]({
      ...this.roundCtx!,
      state: this.state,
      now: () => Date.now(),
      sendTo: (id, type, msg) => {
        const sid = this.state.players.get(id)?.sid;
        this.clients.find((c) => c.sessionId === sid)?.send(type, msg);
      },
    });
  }

  /** 미니게임이 쓰는 상태를 판 시작 전 모양으로 (팀/역할은 유지) */
  private resetGameState() {
    for (const p of this.state.players.values()) {
      p.value = 0;
      p.x = 0;
      p.y = 0;
      p.z = 0;
      p.rot = 0;
      p.stun = false;
      p.flag = "";
      p.react = 0;
      if (p.role !== "solo" && p.role !== "trio") p.role = "";
    }
    this.state.items.clear();
    this.state.cue = "";
    this.state.gameData = "";
    this.state.gameT0 = 0;
  }

  private startPractice() {
    this.resetGameState();
    this.practice = this.makeMinigame();
    this.practice.setup();
    this.practice.start();
  }

  private allPracticeReady() {
    const humans = [...this.state.players.values()].filter((p) => !p.isBot && p.connected);
    return humans.length > 0 && humans.every((p) => p.practiceReady);
  }

  private lastReport = 0;

  /** 로비 방 목록에 내 상태 알리기 */
  private report() {
    const host = this.state.players.get(this.state.hostId);
    reportRoom({
      code: this.roomId,
      name: this.state.name,
      host: host?.nickname ?? "",
      phase: this.state.phase,
      players: this.orderedPlayers().map((p) => ({ nickname: p.nickname, connected: p.connected, isBot: p.isBot })),
    });
  }

  private update(dt: number) {
    if (Date.now() - this.lastReport > 500) {
      this.lastReport = Date.now();
      this.report();
    }
    const phase = this.state.phase as Phase;
    const now = Date.now();

    if (phase === "practice") {
      if (this.practice) {
        this.practice.botTick(dt);
        this.practice.tick(dt);
        // 연습 한 판이 끝나거나, 사람들이 다 탈락했으면 (봇만 남음) 잠깐 뒤 다시 처음부터
        const humans = [...this.state.players.values()].filter((p) => !p.isBot && p.connected);
        const humansOut = humans.length > 0 && humans.every((p) => ["fell", "sawed", "crushed", "out", "boom"].includes(p.flag));
        if (humansOut && !this.practiceOutSince) this.practiceOutSince = now;
        if (!humansOut) this.practiceOutSince = 0;
        if (this.practice.isFinished() || (this.practiceOutSince && now - this.practiceOutSince > 2000)) {
          this.practiceOutSince = 0;
          this.startPractice();
        }
      }
      if (this.allPracticeReady() || now >= this.state.phaseEndsAt) {
        this.practice = null;
        this.resetGameState();
        this.minigame = this.makeMinigame();
        this.minigame.setup();
        this.setPhase("countdown", PHASE_MS.countdown);
      }
      return;
    }
    if (phase === "playing" && this.minigame) {
      this.minigame.botTick(dt);
      this.minigame.tick(dt);
      if (now >= this.state.phaseEndsAt || this.minigame.isFinished()) this.endRound();
      return;
    }
    if (this.state.phaseEndsAt === 0 || now < this.state.phaseEndsAt) return;

    if (phase === "intro") {
      this.setPhase("countdown", PHASE_MS.countdown);
    } else if (phase === "countdown") {
      this.minigame!.start();
      this.setPhase("playing", this.minigame!.durationMs);
    } else if (phase === "roundResult") {
      if (this.state.round < this.state.totalRounds) this.beginRound();
      else this.finish();
    }
  }

  private endRound() {
    const mg = this.minigame!;
    const points = pointsForRound(mg.result(), this.state.doubleRound);
    const tops = new Set(roundTopIds(points));
    for (const p of this.state.players.values()) {
      const pts = points[p.id] ?? 0;
      p.roundPoints = pts;
      p.lastRound = pts;
      p.total += pts;
      if (tops.has(p.id)) p.firsts++;
    }
    this.minigame = null;
    this.state.items.clear();
    this.state.cue = "";
    for (const p of this.state.players.values()) p.stun = false;
    console.log(`[room ${this.roomId}] ${this.state.round}판 결과`, points);
    this.setPhase("roundResult", PHASE_MS.roundResult);
  }

  private finish() {
    const ranked = rankStandings(this.orderedPlayers().map((p) => this.standing(p)));
    for (const r of ranked) this.state.players.get(r.id)!.rank = r.rank;
    this.state.ranking.clear();
    this.state.ranking.push(...ranked.map((r) => r.id));
    for (const p of this.state.players.values()) {
      p.team = -1;
      p.role = "";
    }
    this.setPhase("final", 0);
    console.log(`[room ${this.roomId}] 최종`, ranked);
  }

  private handleTap(playerId: string, at?: number) {
    const mg = this.active();
    if (!mg) return;
    // S5 연타 속도 제한: 초당 15회
    const now = Date.now();
    const times = (this.tapTimes.get(playerId) ?? []).filter((t) => now - t < 1000);
    if (times.length >= TAP_LIMIT_PER_SEC) return;
    times.push(now);
    this.tapTimes.set(playerId, times);
    const sent = Number(at);
    const tapAt = Number.isFinite(sent) ? Math.min(now, Math.max(now - MAX_LAG_COMP_MS, sent)) : now;
    mg.onInput(playerId, { type: "tap", at: tapAt });
  }

  // ---------------------------------------------------------------- 도우미

  private setPhase(phase: Phase, durationMs: number) {
    this.state.phase = phase;
    this.state.phaseEndsAt = durationMs > 0 ? Date.now() + durationMs : 0;
  }

  private dropPlayer(p: Player) {
    if (this.state.phase === "lobby") {
      this.state.players.delete(p.id);
    } // 게임 중에는 점수와 자리를 남기고(끊김 표시) 그 판은 입력 없이 진행 = 자연히 꼴찌
    if (this.state.hostId === p.id) this.passHost();
    this.updateLock();
    console.log(`[room ${this.roomId}] 나감: ${p.nickname}`);
  }

  private passHost() {
    const next = this.orderedPlayers().find((x) => x.connected && !x.isBot);
    this.setHost(next?.id ?? "");
  }

  private setHost(id: string) {
    for (const p of this.state.players.values()) p.isHost = p.id === id;
    this.state.hostId = id;
    const host = this.state.players.get(id);
    if (host) host.ready = false;
  }

  private isHost(client: Client) {
    return this.state.hostId === this.pid(client);
  }

  private orderedPlayers(): Player[] {
    return [...this.state.players.values()].sort((a, b) => a.joinOrder - b.joinOrder);
  }

  private standing(p: Player): Standing {
    return { id: p.id, total: p.total, firsts: p.firsts, lastRound: p.lastRound, joinOrder: p.joinOrder };
  }

  private isColorFree(color: number, selfId?: string) {
    if (!Number.isInteger(color) || color < 0 || color >= PLAYER_COLORS.length) return false;
    return ![...this.state.players.values()].some((p) => p.id !== selfId && p.color === color);
  }

  private freeColor(wanted?: number): number {
    if (wanted !== undefined && this.isColorFree(wanted)) return wanted;
    for (let i = 0; i < PLAYER_COLORS.length; i++) if (this.isColorFree(i)) return i;
    return 0;
  }

  /** 방은 잠그지 않음 (게임 중에도 같은 닉네임 복귀가 되도록). 인원/진행 중 제한은 onJoin에서 */
  private updateLock() {
    // 일부러 비워 둠
  }
}

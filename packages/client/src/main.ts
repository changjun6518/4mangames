// 클라이언트는 입력을 보내고 그리기만 합니다. 게임 판단은 전부 서버.
import "./style.css";
import type { Room } from "colyseus.js";
import { CODE_LENGTH, RECONNECT_SECONDS, PLAYER_COLORS, getMinigameInfo, normalizeCode, sanitizeNickname } from "@party/shared";
import { TouchControls } from "./controls.ts";
import { sfx } from "./sfx.ts";
import { Music } from "./music.ts";
import { redirectOutOfInAppBrowser } from "./inapp.ts";
import { bindChat, setChatInGame, showChat } from "./chat.ts";
import {
  ServerClock,
  clearSession,
  createRoom,
  joinRoom,
  loadSession,
  reconnect,
  reconnectLoop,
  joinHub,
  wakeReconnect,
  onLateReconnect,
  isSocketOpen,
  dropConnection,
  joinRoom as rejoinRoom,
  saveSession,
  send,
} from "./net.ts";
import { PartyScene } from "./scene.ts";
import {
  countdownScreen,
  finalScreen,
  homeScreen,
  introScreen,
  lobbyScreen,
  messageScreen,
  orderedPlayers,
  playingScreen,
  practiceScreen,
  roundResultScreen,
  type StateView,
  type HubView,
  hubScreen,
  type ViewCtx,
} from "./ui/screens.ts";

const app = document.getElementById("app")!;
const toastEl = document.getElementById("toast")!;
const scene = new PartyScene(document.getElementById("scene") as HTMLCanvasElement);
const clock = new ServerClock();
const controls = new TouchControls({
  onTap: () => room?.send("tap", { at: clock.now() }),
  onMove: (x, z) => room?.send("move", { x, z }),
  onAction: (kind) => {
    room?.send("action", { kind });
    const fx = getMinigameInfo(state?.gameId ?? "")?.actionFx?.[kind];
    if (fx) scene.localAction(fx);
  },
});
let lastCueSeq = -1;
// 로비(접속자 + 방 목록)
let hub: Room | null = null;
let hubState: HubView | null = null;

async function enterHub() {
  const nickname = readNickname();
  if (hub) {
    hub.send("setName", { nickname });
    render();
    return;
  }
  busy = true;
  render();
  try {
    const h = await joinHub(nickname);
    hub = h;
    bindChat(h, nickname);
    h.onStateChange((s: any) => {
      hubState = s.toJSON() as HubView;
      if (!room) render();
    });
    h.onLeave(() => {
      if (hub === h) {
        hub = null;
        hubState = null;
        if (!room) render();
      }
    });
  } catch (e) {
    toast(`로비에 들어갈 수 없어요: ${errMsg(e)}`);
  } finally {
    busy = false;
    render();
  }
}

function leaveHub() {
  const h = hub;
  hub = null;
  hubState = null;
  void h?.leave(true);
}
// 연습 라운지의 준비완료 버튼 (조작 레이어보다 위에 있어야 눌림)
const readyBtn = document.getElementById("practice-ready") as HTMLButtonElement;
function togglePracticeReady() {
  if (!room || !state || state.phase !== "practice") return;
  const me = state.players[myId()];
  room.send("practiceReady", { ready: !me?.practiceReady });
}
readyBtn.addEventListener("click", togglePracticeReady);
window.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && state?.phase === "practice" && (e.target as HTMLElement)?.tagName !== "INPUT") togglePracticeReady();
});
function paintReadyBtn(s: StateView | null, me: string) {
  const show = !!s && s.phase === "practice";
  readyBtn.hidden = !show;
  if (!show || !s) return;
  const ready = !!s.players[me]?.practiceReady;
  const text = ready ? "준비완료 ✓ (취소하려면 다시 누르기)" : "다 익혔으면 준비완료!";
  if (readyBtn.textContent !== text) readyBtn.textContent = text;
  readyBtn.classList.toggle("on", ready);
}

// 내가 누르는 방향을 매 프레임 장면에 알려 줌 (예측 이동)
requestAnimationFrame(function feedInput() {
  const v = controls.getVec();
  const info = getMinigameInfo(state?.gameId ?? "");
  // 들고 있으면 느려지는 게임 (폭탄은 빨라짐)
  const me = state && room ? state.players[myId()] : null;
  let speed = info?.moveSpeed ?? 0;
  if (me?.role === "crown") speed = 4.2;
  if (me?.role === "snow") speed = 4.3;
  if (me?.role === "bomb") speed = 5.8;
  if (me?.flag === "block") speed = 1.4;
  // 화면 예측 이동은 기본으로 끔 (원래 방식: 서버 위치를 부드럽게 따라감).
  // 주소에 ?predict 를 붙이면 예측 이동을 켜서 비교해 볼 수 있음
  if (!location.search.includes("predict") || location.search.includes("nopredict")) speed = 0;
  scene.setLocalInput(v.x, v.z, speed);
  scene.setLatency(clock.rtt);
  requestAnimationFrame(feedInput);
});

// 게임 중 메뉴: 누구나 나가기, 방장은 게임 중단 (조작 레이어보다 위)
const gameMenu = document.getElementById("game-menu")!;
const gmLeave = document.getElementById("gm-leave") as HTMLButtonElement;
const gmAbort = document.getElementById("gm-abort") as HTMLButtonElement;
gmLeave.addEventListener("click", () => {
  if (confirm("게임에서 나갈까요? 이번 게임 점수는 남지만 더 참여할 수 없어요.")) void leave();
});
gmAbort.addEventListener("click", () => {
  if (room && confirm("게임을 중단하고 모두 대기실로 돌아갈까요?")) room.send("abortGame", {});
});
function paintGameMenu(s: StateView | null, me: string) {
  const inGame = !!s && ["intro", "practice", "countdown", "playing", "roundResult"].includes(s.phase);
  gameMenu.hidden = !inGame;
  gmAbort.hidden = !(s && s.hostId === me);
}

// 배경음악 + 소리 끄기 버튼
const music = new Music();
const muteBtn = document.getElementById("mute") as HTMLButtonElement;
const paintMute = () => {
  const t = music.isMuted() ? "🔇" : "🔊";
  if (muteBtn.textContent !== t) muteBtn.textContent = t;
};
paintMute();
muteBtn.addEventListener("click", () => {
  music.toggleMute();
  paintMute();
});
// 가짜 찾기: 나에게만 온 비밀 지시
let secret: { role: "normal" | "fake"; color?: number } | null = null;
let secretRound = -1;
let askedSecret = false;
// 디버그용: 콘솔에서 __party.state로 현재 상태 확인
(window as unknown as { __party: object }).__party = {
  get state() {
    return state;
  },
  get me() {
    return myId();
  },
  get room() {
    return room;
  },
  scene,
};
scene.setTimeSource(() => (state?.gameT0 ? (clock.now() - state.gameT0) / 1000 : 0));

// 효과음: 상태가 바뀐 순간을 잡아서 재생
let prevMe: { y: number; stun: boolean; flag: string; value: number } | null = null;
let prevPhase = "";
let prevSecs = -1;
let prevItemCount = 0;
function playSounds(s: StateView, me: string, remainingMs: number) {
  const p = s.players[me];
  if (s.phase === "countdown") {
    const n = Math.ceil(remainingMs / 1000);
    if (n !== prevSecs && n > 0 && n <= 3) sfx.tick();
    prevSecs = n;
  }
  if (s.phase === "playing" && prevPhase === "countdown") sfx.go();
  if (p && prevMe && s.phase === "playing") {
    if (p.y > 0.15 && prevMe.y <= 0.05 && p.y < 2) sfx.jump();
    if (p.y > prevMe.y + 0.6) sfx.boing();
    if (p.stun && !prevMe.stun) sfx.bonk();
    if (p.flag === "dash" && prevMe.flag !== "dash") sfx.whoosh();
    if (p.flag === "block" && prevMe.flag !== "block") sfx.shield();
    if (p.flag !== prevMe.flag) {
      if (p.flag === "crushed" || p.flag === "sawed") sfx.crush();
      else if (p.flag === "falling") sfx.out();
      else if (p.flag === "fell") sfx.boom();
      else if (p.flag === "finish") sfx.finish();
      else if (p.flag === "early") sfx.out();
      else if (p.flag === "right") sfx.finish();
      else if (p.flag === "wrong") sfx.out();
    }
  }
  const items = Object.keys(s.items ?? {}).length;
  prevItemCount = items;
  prevPhase = s.phase;
  prevMe = p ? { y: p.y, stun: p.stun, flag: p.flag, value: p.value } : null;
}

const NICK_KEY = "party.nickname";

let room: Room | null = null;
let state: StateView | null = null;
let linkCode = parseLinkCode();
let busy = false;
let reconnecting: string | null = null;
let lastHtml = "";

function parseLinkCode(): string {
  const m = location.pathname.match(/^\/r\/([A-Za-z]{4})\/?$/);
  return m ? normalizeCode(m[1]) : "";
}

function toast(msg: string) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout((toast as any)._t);
  (toast as any)._t = setTimeout(() => (toastEl.hidden = true), 3000);
}

let lastWriteAt = 0;
let pendingHtml: string | null = null;
let pendingTimer = 0;

/**
 * 화면 글자(HUD) 다시 그리기. 게임 중엔 상태가 초당 30번 오는데 매번 다시 그리면 폰이 버벅거려서
 * 게임/연습 중에는 초당 최대 10번만 그림 (캐릭터 움직임은 3D 장면이 따로 매 프레임 그림)
 */
function setHtml(html: string) {
  if (html === lastHtml && pendingHtml === null) return;
  const busyPhase = document.body.dataset.phase === "playing" || document.body.dataset.phase === "practice";
  const now = performance.now();
  if (busyPhase && now - lastWriteAt < 100) {
    pendingHtml = html;
    if (!pendingTimer) {
      pendingTimer = window.setTimeout(() => {
        pendingTimer = 0;
        const h = pendingHtml;
        pendingHtml = null;
        if (h !== null && h !== lastHtml) writeHtml(h);
      }, 100 - (now - lastWriteAt));
    }
    return;
  }
  pendingHtml = null;
  if (html !== lastHtml) writeHtml(html);
}

function writeHtml(html: string) {
  lastHtml = html;
  lastWriteAt = performance.now();
  app.innerHTML = html;
}

// ------------------------------------------------------------------ 그리기

/** 내 플레이어 id: 지금 내 연결(sessionId)이 조종하는 플레이어 (같은 닉네임으로 복귀하면 sessionId와 다를 수 있음) */
function myId(): string {
  if (!room || !state) return "";
  const sid = room.sessionId;
  return Object.values(state.players).find((p) => p.sid === sid)?.id ?? sid;
}

function render() {
  if (reconnecting) {
    setHtml(messageScreen("다시 연결하는 중…", reconnecting));
    return;
  }
  if ((!room || !state) && hub && hubState && !linkCode) {
    showChat(true);
    paintGameMenu(null, "");
    paintReadyBtn(null, "");
    music.set("calm");
    scene.setView("home", "lobby", "");
    scene.setActors([]);
    scene.setItems({});
    controls.setMode("none");
    setHtml(hubScreen(hubState, localStorage.getItem(NICK_KEY) ?? "", busy));
    return;
  }
  if (!room || !state) {
    showChat(false);
    paintGameMenu(null, "");
    paintReadyBtn(null, "");
    music.set("calm");
    scene.setView("home", "lobby", "");
    scene.setActors([]);
    scene.setItems({});
    controls.setMode("none");
    setHtml(
      homeScreen({
        nickname: (document.getElementById("nickname") as HTMLInputElement)?.value ?? localStorage.getItem(NICK_KEY) ?? "",
        code: (document.getElementById("code") as HTMLInputElement)?.value ?? linkCode,
        busy,
        fromLink: !!linkCode,
      }),
    );
    return;
  }

  const s = state;
  const ctx: ViewCtx = {
    secret: secretRound === s.round ? secret : null,
    me: myId(),
    remainingMs: s.phaseEndsAt ? s.phaseEndsAt - clock.now() : 0,
    shareUrl: `${location.origin}/r/${s.code}`,
  };

  const info = getMinigameInfo(s.gameId);
  // 게임 중엔 긴박한 음악, 10초 남으면 더 빠르게. 로비/결과는 느긋하게
  const tense = ["countdown", "playing"].includes(s.phase);
  music.setHost(s.hostId === ctx.me);
  paintMute();
  music.set(tense ? "tense" : "calm", s.phase === "playing" && ctx.remainingMs > 0 && ctx.remainingMs < 10000);
  const inGame = ["intro", "practice", "countdown", "playing", "roundResult"].includes(s.phase);
  scene.setView(s.phase, inGame && info ? "arena" : "lobby", s.gameId);
  scene.setActors(
    orderedPlayers(s).map((p) => ({
      id: p.id,
      color: PLAYER_COLORS[p.color]?.hex ?? "#999",
      ready: p.ready || p.isHost,
      connected: p.connected,
      value: p.value,
      rank: p.rank,
      x: p.x,
      y: p.y,
      z: p.z,
      rot: p.rot,
      stun: p.stun,
      flag: p.flag,
      role: p.role,
      react: p.react,
      isMe: p.id === ctx.me,
    })),
  );
  scene.setItems(s.items ?? {});
  scene.setDodge(inGame && s.gameId === "dodge");
  scene.setPads(inGame && s.gameId === "fake");
  scene.setSnow(inGame && s.gameId === "snow");
  if (s.gameId === "fake" && s.phase === "playing" && secretRound !== s.round && !askedSecret) {
    askedSecret = true;
    room.send("askSecret", {});
  }
  scene.setCrumble(inGame && s.gameId === "crumble", s.gameData);
  scene.setSumo(inGame && s.gameId === "sumo");
  {
    let reveal: boolean | null = null;
    if (s.gameId === "memory" && s.gameData.includes('"stage":"answer"')) {
      try {
        reveal = !!JSON.parse(s.gameData).answer;
      } catch {
        /* 무시 */
      }
    }
    scene.setMemory(inGame && s.gameId === "memory", reveal);
  }
  scene.setSandwich(inGame && s.gameId === "sandwich", s.gameId === "sandwich" ? s.gameData : "");
  controls.setCooldown("a", (s.gameId === "sumo" || s.gameId === "crown" || s.gameId === "sandwich") && (s.players[ctx.me]?.react ?? 0) > 0);
  playSounds(s, ctx.me, ctx.remainingMs);
  if (s.cueSeq !== lastCueSeq) {
    if (lastCueSeq !== -1) {
      scene.cue(s.cue);
      const [kind, ex, ez] = s.cue.split(":");
      if (ex !== undefined) {
        scene.impact(kind, Number(ex), Number(ez));
        if (kind === "grab") sfx.coin();
        else if (kind === "smash" || kind === "boom") sfx.boom();
        else if (kind === "pass" || kind === "throw") sfx.whoosh();
        else if (kind === "windup") sfx.charge();
        else if (kind === "freeze") sfx.freeze();
        else if (kind === "ko") sfx.out();
        else if (kind === "splat") sfx.land();
        else if (kind === "newbomb") sfx.tick();
        else if (kind === "saw") sfx.crush();
        else if (kind === "thud") sfx.land();
        else if (kind === "parry") sfx.parry();
        else if (kind === "stack") sfx.finish();
        else if (kind === "put") sfx.land();
        else if (kind === "nope") sfx.out();
        else if (kind === "block") sfx.shield();
        else sfx.bonk();
      }
    }
    if (s.cue === "flash") navigator.vibrate?.(30);
    lastCueSeq = s.cueSeq;
  }
  controls.setButtonLabel(info?.actionLabel ?? "점프");
  controls.setButtonLabels2("돌진", info?.actionLabel2 ?? "방어");
  controls.setMode(
    (s.phase === "playing" || s.phase === "practice") && info && !(s.gameId === "fake" && s.cue !== "move") && !(s.gameId === "memory" && !s.gameData.includes('"stage":"ask"')) ? info.controls : "none",
  );

  paintReadyBtn(s, ctx.me);
  paintGameMenu(s, ctx.me);
  // 채팅은 대기실과 최종 결과 화면에서만 (게임 중엔 가리지 않게)
  // 채팅은 언제나. 게임 중에는 작은 말풍선 버튼으로 접힘
  showChat(true);
  setChatInGame(inGame);
  document.body.dataset.phase = s.phase;
  switch (s.phase) {
    case "lobby":
      return setHtml(lobbyScreen(s, ctx));
    case "intro":
      return setHtml(introScreen(s, ctx));
    case "countdown":
      return setHtml(countdownScreen(s, ctx));
    case "practice":
      return setHtml(practiceScreen(s, ctx));
    case "playing":
      return setHtml(playingScreen(s, ctx));
    case "roundResult":
      return setHtml(roundResultScreen(s, ctx));
    case "final":
      return setHtml(finalScreen(s, ctx));
  }
}

// 남은 시간 표시용
setInterval(() => {
  if (state && state.phaseEndsAt) render();
}, 200);

// ------------------------------------------------------------------ 방 연결

function attachRoom(r: Room) {
  leaveHub();
  bindChat(r, localStorage.getItem(NICK_KEY) ?? "");
  room = r;
  saveSession(r);
  clock.attach(r);
  history.replaceState(null, "", `/r/${r.roomId}`);
  linkCode = r.roomId;

  r.onStateChange((s: any) => {
    state = s.toJSON() as StateView;
    render();
  });
  r.onMessage("error", (msg: { message: string }) => toast(msg.message));
  r.onMessage("secret", (msg: { role: "normal" | "fake"; color?: number }) => {
    secret = msg;
    secretRound = state?.round ?? -1;
    askedSecret = false;
    render();
  });
  r.onLeave((code) => void handleDrop(r, code));
}

const abandoned = new WeakSet<Room>();

async function handleDrop(r: Room, code: number) {
  if (abandoned.has(r)) return;
  abandoned.add(r);
  {
    // 1000 = 직접 나감, 4000번대 = 서버가 정상적으로 내보냄
    const token = r.reconnectionToken;
    room = null;
    state = null;
    if (code === 1000 || code >= 4000) {
      if (code === 4011) toast("다른 기기나 브라우저에서 같은 닉네임으로 들어왔어요");
      if (code === 4012) toast("방장이 방에서 내보냈어요");
      clearSession();
      // 방 링크로 들어왔어도 이제 그 방엔 없으니 첫 주소로
      linkCode = "";
      history.replaceState(null, "", "/");
      render();
      if (code !== 4011 && localStorage.getItem(NICK_KEY)) void enterHub();
      return;
    }
    const again = await recover(r.roomId, token);
    reconnecting = null;
    if (again) {
      attachRoom(again);
      toast("다시 연결됐어요");
      return;
    }
    clearSession();
    toast("연결이 끊겼어요");
    render();
    if (localStorage.getItem(NICK_KEY)) void enterHub();
  }
}

let wakeRecover: (() => void) | null = null;

/**
 * 원래 자리로 복귀. 재접속 토큰을 먼저 써 보고, 안 되면 바로 같은 닉네임으로 그 방에 다시 들어감.
 * (같은 닉네임이면 서버가 원래 자리로 돌려줌. 서버가 아직 이전 연결을 살아 있다고 봐도 됨)
 */
async function recover(roomId: string, token: string): Promise<Room | null> {
  const nickname = localStorage.getItem(NICK_KEY) ?? "";
  const until = Date.now() + RECONNECT_SECONDS * 1000;
  let late: Room | null = null;
  onLateReconnect((r) => {
    if (room || late) r.connection.close();
    else {
      late = r;
      wakeRecover?.();
    }
  });
  try {
    let n = 0;
    while (Date.now() < until) {
      if (late) return late;
      reconnecting = n === 0 ? "다시 연결하는 중…" : `다시 연결하는 중… (${n + 1}번째 시도)`;
      render();
      try {
        return await reconnect(token);
      } catch {
        /* 다음 방법 */
      }
      if (late) return late;
      if (nickname) {
        try {
          return await withTimeout(rejoinRoom(roomId, { nickname }), 6000);
        } catch (e) {
          // 방이 아예 없어졌으면 그만
          if (/not found|찾을 수/i.test(errMsg(e))) return null;
        }
      }
      n++;
      await new Promise<void>((res) => {
        wakeRecover = res;
        setTimeout(res, 1500);
      });
      wakeRecover = null;
    }
    return late;
  } finally {
    onLateReconnect(null);
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

// 다른 앱(카톡 등)에 갔다가 돌아왔을 때: 연결이 죽어 있으면 바로 다시 연결
let probing = false;
function checkConnection() {
  if (document.visibilityState !== "visible") return;
  if (reconnecting) {
    wakeReconnect();
    wakeRecover?.();
    return;
  }
  const r = room;
  if (!r) {
    // 끊긴 채로 첫 화면에 와 있으면 저장된 자리로 복귀 시도
    const saved = loadSession();
    if (saved && !busy) {
      busy = true;
      recover(saved.roomId, saved.token)
        .then((again) => {
          reconnecting = null;
          if (again) attachRoom(again);
          else clearSession();
        })
        .finally(() => {
          busy = false;
          render();
        });
    }
    return;
  }
  if (!isSocketOpen(r)) {
    dropConnection(r);
    void handleDrop(r, 1006);
    return;
  }
  // 소켓이 열려 보여도 실제로 죽었을 수 있음: ping 보내고 2.5초 안에 답 없으면 끊고 재접속
  if (probing) return;
  probing = true;
  const sentAt = Date.now();
  try {
    r.send("ping", { t: sentAt });
  } catch {
    /* 무시 */
  }
  setTimeout(() => {
    probing = false;
    if (room === r && clock.lastPong < sentAt) {
      dropConnection(r);
      void handleDrop(r, 1006);
    }
  }, 2500);
}
document.addEventListener("visibilitychange", checkConnection);
window.addEventListener("pageshow", checkConnection);
window.addEventListener("online", checkConnection);
window.addEventListener("focus", checkConnection);

function readNickname() {
  const input = document.getElementById("nickname") as HTMLInputElement | null;
  const raw = input ? input.value : localStorage.getItem(NICK_KEY) ?? "";
  // 이름을 안 적으면 겹치지 않게 번호를 붙임 (같은 이름 = 같은 사람으로 보기 때문)
  const nickname = raw.trim() ? sanitizeNickname(raw) : localStorage.getItem(NICK_KEY) || `플레이어${Math.floor(Math.random() * 90) + 10}`;
  localStorage.setItem(NICK_KEY, nickname);
  return nickname;
}

async function doCreate() {
  // 화면을 다시 그리기 전에 입력값을 먼저 읽음
  const roomName = (document.getElementById("roomName") as HTMLInputElement | null)?.value ?? "";
  const nickname = readNickname();
  busy = true;
  render();
  try {
    attachRoom(await createRoom({ nickname, roomName }));
  } catch (e) {
    toast(`방을 만들 수 없어요: ${errMsg(e)}`);
  } finally {
    busy = false;
    render();
  }
}

async function doJoin() {
  const code = linkCode || normalizeCode((document.getElementById("code") as HTMLInputElement)?.value ?? "");
  if (code.length !== CODE_LENGTH) {
    toast("방 코드 4글자를 입력하세요");
    return;
  }
  busy = true;
  render();
  try {
    attachRoom(await joinRoom(code, { nickname: readNickname() }));
  } catch (e) {
    const m = errMsg(e);
    toast(/not found|찾을 수/i.test(m) ? `방 ${code}을(를) 찾을 수 없어요` : m.includes("locked") ? "방이 가득 찼거나 게임 중이에요" : m);
  } finally {
    busy = false;
    render();
  }
}

function errMsg(e: unknown) {
  return (e as any)?.message ?? String(e);
}

async function leave() {
  const r = room;
  clearSession();
  history.replaceState(null, "", "/");
  linkCode = "";
  room = null;
  state = null;
  render();
  await r?.leave(true);
  // 방에서 나오면 로비로
  if (localStorage.getItem(NICK_KEY)) void enterHub();
}

async function joinFromList(code: string) {
  busy = true;
  render();
  try {
    attachRoom(await joinRoom(code, { nickname: readNickname() }));
  } catch (e) {
    toast(errMsg(e));
  } finally {
    busy = false;
    render();
  }
}

async function share() {
  const url = `${location.origin}/r/${state?.code}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: "파티 게임", text: `방 코드 ${state?.code}`, url });
      return;
    } catch {
      /* 취소 */
    }
  }
  const input = document.querySelector<HTMLInputElement>("input.share");
  input?.select();
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(url);
    else document.execCommand("copy");
    toast("링크를 복사했어요");
  } catch {
    toast("링크를 길게 눌러 복사하세요");
  }
}

// ------------------------------------------------------------------ 입력

app.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-action]");
  if (!el || (el as HTMLButtonElement).disabled) return;
  const a = el.dataset.action;
  const r = room;
  switch (a) {
    case "create":
    case "hubCreate":
      return void doCreate();
    case "enterHub":
      return void enterHub();
    case "hubJoin":
      return void joinFromList(el.dataset.code!);
    case "changeName":
      leaveHub();
      lastHtml = "";
      return render();
    case "join":
      return void doJoin();
    case "forgetLink":
      linkCode = "";
      history.replaceState(null, "", "/");
      lastHtml = "";
      return render();
    case "selectShare":
      return (el as HTMLInputElement).select();
    case "share":
      return void share();
    case "leave":
      return void leave();
  }
  if (!r || !state) return;
  const me = state.players[myId()];
  switch (a) {
    case "color":
      return send(r, "setProfile", { color: Number(el.dataset.color) });
    case "rename": {
      const n = prompt("새 닉네임 (10자 이내)", me?.nickname ?? "");
      if (n !== null) {
        localStorage.setItem(NICK_KEY, sanitizeNickname(n));
        send(r, "setProfile", { nickname: n });
      }
      return;
    }
    case "ready":
      return send(r, "ready", { ready: !me?.ready });
    case "rounds":
      return send(r, "settings", { rounds: Number(el.dataset.n) });
    case "addBot":
      return send(r, "addBot", {});
    case "removeBot":
      return send(r, "removeBot", { id: el.dataset.id! });
    case "kick":
      if (confirm(`${el.dataset.name}님을 방에서 내보낼까요?`)) send(r, "kick", { id: el.dataset.id! });
      return;
    case "start":
      return send(r, "start", {});
    case "backToLobby":
      return send(r, "backToLobby", {});
    case "vote":
      return send(r, "vote", { target: el.dataset.id! });
  }
});

app.addEventListener("change", (e) => {
  const el = e.target as HTMLInputElement;
  const r = room;
  if (!r || !state) return;
  switch (el.dataset.action) {
    case "random":
      return send(r, "settings", { randomGames: el.checked });
    case "doubleLast":
      return send(r, "settings", { doubleLast: el.checked });
    case "toggleGame": {
      const set = new Set(state.settings.minigames);
      if (el.checked) set.add(el.dataset.id!);
      else set.delete(el.dataset.id!);
      return send(r, "settings", { minigames: [...set] });
    }
  }
});

app.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  const id = (e.target as HTMLElement).id;
  if (id === "code") void doJoin();
  if (id === "nickname") void (linkCode ? doJoin() : doCreate());
});

// ------------------------------------------------------------------ 확대 막기
// 아이폰 사파리는 user-scalable=no를 무시해서, 버튼을 빠르게 두 번 누르면 화면이 확대됨
let lastTouchEnd = 0;
document.addEventListener(
  "touchend",
  (e) => {
    const now = Date.now();
    // 로비 버튼/체크박스는 빠르게 연달아 눌러도 되게 제외 (거기는 CSS touch-action으로 확대만 막음)
    const t = e.target as HTMLElement;
    const ui = t.closest?.("button, input, label, form, [data-action]");
    if (!ui && now - lastTouchEnd < 350) e.preventDefault();
    lastTouchEnd = now;
  },
  { passive: false },
);
document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });
for (const ev of ["gesturestart", "gesturechange", "gestureend"]) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener(
  "touchmove",
  (e) => {
    // 두 손가락 핀치 확대 막기
    if ((e as TouchEvent).touches.length > 1) e.preventDefault();
  },
  { passive: false },
);

// ------------------------------------------------------------------ 시작

(async function boot() {
  // 카톡 등 앱 안 브라우저면 크롬/사파리로 넘김
  if (redirectOutOfInAppBrowser()) return;
  const saved = loadSession();
  if (saved && (!linkCode || saved.roomId === linkCode)) {
    // 페이지가 새로 열렸어도(폰이 탭을 정리한 경우 등) 원래 자리로 복귀
    const r = await recover(saved.roomId, saved.token);
    reconnecting = null;
    if (r) {
      attachRoom(r);
      return;
    }
    clearSession();
  }
  render();
  if (!linkCode && localStorage.getItem(NICK_KEY)) void enterHub();
})();

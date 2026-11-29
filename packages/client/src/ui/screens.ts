// 화면별 HTML. 버튼은 data-action 속성으로 main.ts의 이벤트 위임에 연결됩니다.
import {
  PHASE_MS,
  FAKE_PADS,
  type FakeReveal,
  MAX_PLAYERS,
  MINIGAMES,
  MODE_LABEL,
  PLAYER_COLORS,
  ROUND_OPTIONS,
  TEAM_COLORS,
  TEAM_NAMES,
  getMinigameInfo,
} from "@party/shared";
import type { MemoryData, SandwichData } from "@party/shared";
import { ingredient } from "@party/shared";
import { memoryArt, memoryThemeName } from "../memoryArt.ts";

export interface PlayerView {
  id: string;
  practiceReady: boolean;
  sid: string;
  nickname: string;
  color: number;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  isBot: boolean;
  joinOrder: number;
  total: number;
  firsts: number;
  lastRound: number;
  roundPoints: number;
  rank: number;
  team: number;
  role: string;
  value: number;
  x: number;
  y: number;
  z: number;
  rot: number;
  stun: boolean;
  flag: string;
  react: number;
}

export interface StateView {
  code: string;
  name: string;
  phase: string;
  hostId: string;
  players: Record<string, PlayerView>;
  settings: { rounds: number; randomGames: boolean; minigames: string[]; doubleLast: boolean };
  round: number;
  totalRounds: number;
  gameId: string;
  doubleRound: boolean;
  phaseEndsAt: number;
  gameText: string;
  items: Record<string, { kind: string; x: number; y: number; z: number }>;
  cue: string;
  cueSeq: number;
  gameData: string;
  gameT0: number;
  ranking: string[];
}

export interface ViewCtx {
  me: string;
  /** 가짜 찾기 비밀 지시 */
  secret?: { role: "normal" | "fake"; color?: number } | null;
  /** 현재 단계 남은 시간(ms) */
  remainingMs: number;
  shareUrl: string;
}

export function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function orderedPlayers(s: StateView): PlayerView[] {
  return Object.values(s.players).sort((a, b) => a.joinOrder - b.joinOrder);
}

const colorHex = (p: PlayerView) => PLAYER_COLORS[p.color]?.hex ?? "#999";

function nameTag(p: PlayerView, me: string) {
  return `<span class="dot" style="background:${colorHex(p)}"></span><span class="name">${esc(p.nickname)}</span>${
    p.id === me ? '<span class="me">나</span>' : ""
  }${p.isHost ? '<span class="crown" title="호스트">👑</span>' : ""}${p.isBot ? '<span class="tag">봇</span>' : ""}${
    !p.connected ? '<span class="tag warn">끊김</span>' : ""
  }`;
}

function secs(ms: number) {
  return Math.max(0, Math.ceil(ms / 1000));
}

// ------------------------------------------------------------------ 첫 화면

export interface HubView {
  people: Record<string, { nickname: string; status: string; roomCode: string; roomName: string }>;
  rooms: Record<string, { code: string; name: string; host: string; phase: string; count: number; max: number; players: string[] }>;
}

const STATUS_LABEL: Record<string, string> = { lobby: "로비", room: "방에서 대기", game: "게임 중", away: "잠깐 끊김" };

/** 로비: 접속자 목록 + 방 목록 + 방 만들기 */
export function hubScreen(h: HubView, me: string, busy: boolean) {
  const people = Object.values(h.people).sort((a, b) => (a.nickname === me ? -1 : b.nickname === me ? 1 : a.nickname.localeCompare(b.nickname)));
  const rooms = Object.values(h.rooms).sort((a, b) => Number(b.players.includes(me)) - Number(a.players.includes(me)) || a.name.localeCompare(b.name));
  const peopleHtml = people.length
    ? people
        .map(
          (p) => `<li class="person ${p.nickname === me ? "mine" : ""}"><span class="st st-${p.status}"></span><b>${esc(p.nickname)}</b>${
            p.nickname === me ? '<span class="me">나</span>' : ""
          }<span class="st-label">${STATUS_LABEL[p.status] ?? p.status}${p.roomName ? ` · ${esc(p.roomName)}` : ""}</span></li>`,
        )
        .join("")
    : '<li class="empty">아직 아무도 없어요</li>';
  const roomsHtml = rooms.length
    ? rooms
        .map((r) => {
          const mine = r.players.includes(me);
          const inGame = r.phase !== "lobby";
          const full = r.count >= r.max;
          const btn = mine
            ? `<button class="primary" data-action="hubJoin" data-code="${r.code}" ${busy ? "disabled" : ""}>돌아가기</button>`
            : `<button data-action="hubJoin" data-code="${r.code}" ${busy || inGame || full ? "disabled" : ""}>${inGame ? "게임 중" : full ? "가득 참" : "들어가기"}</button>`;
          return `<li class="room-item ${mine ? "mine" : ""}">
            <div class="room-main"><b>${esc(r.name)}</b> <span class="tag">${r.code}</span>
              <div class="room-sub">${r.count}/${r.max}명 · ${inGame ? "게임 중" : "대기 중"} · ${esc(r.players.join(", "))}</div></div>
            ${btn}</li>`;
        })
        .join("")
    : '<li class="empty">열린 방이 없어요. 하나 만들어 보세요!</li>';
  return `
  <div class="hub">
    <section class="panel hub-rooms">
      <div class="hub-head"><h2>방 목록</h2><span class="hub-me">${esc(me)} <button class="link" data-action="changeName">닉네임 바꾸기</button></span></div>
      <div class="row create-row">
        <input id="roomName" maxlength="16" placeholder="방 이름 (비우면 자동)" autocomplete="off" />
        <button class="primary" data-action="hubCreate" ${busy ? "disabled" : ""}>방 만들기</button>
      </div>
      <ul class="room-list">${roomsHtml}</ul>
      <div class="row code-row"><input id="code" class="code-input" maxlength="4" placeholder="코드" autocomplete="off" autocapitalize="characters" /><button data-action="join" ${busy ? "disabled" : ""}>코드로 입장</button></div>
    </section>
    <section class="panel hub-people">
      <h3>접속 중 ${people.length}명</h3>
      <ul class="people">${peopleHtml}</ul>
    </section>
  </div>`;
}

export function homeScreen(opts: { nickname: string; code: string; busy: boolean; fromLink: boolean }) {
  return `
  <div class="panel home">
    <h1>파티 게임</h1>
    <p class="sub">친구 4명이 폰으로 같이 하는 미니게임</p>
    <label class="field">닉네임
      <input id="nickname" maxlength="10" value="${esc(opts.nickname)}" placeholder="10자 이내" autocomplete="off" />
    </label>
    ${
      opts.fromLink
        ? `<p class="joining">방 <b>${esc(opts.code)}</b>에 들어갑니다</p>
           <button class="primary big" data-action="join" ${opts.busy ? "disabled" : ""}>입장</button>
           <button class="link" data-action="forgetLink">다른 방 / 새 방</button>`
        : `<button class="primary big" data-action="enterHub" ${opts.busy ? "disabled" : ""}>입장하기</button>
           <p class="hint">닉네임이 곧 아이디예요. 같은 닉네임으로 들어오면 원래 자리로 돌아가요.</p>
           <div class="or">또는 방 코드로 바로 입장</div>
           <div class="row">
             <input id="code" class="code-input" maxlength="4" value="${esc(opts.code)}" placeholder="ABCD" autocomplete="off" autocapitalize="characters" />
             <button data-action="join" ${opts.busy ? "disabled" : ""}>입장</button>
           </div>`
    }
  </div>`;
}

export function messageScreen(title: string, body = "") {
  return `<div class="panel center"><h2>${esc(title)}</h2>${body ? `<p>${esc(body)}</p>` : ""}</div>`;
}

// ------------------------------------------------------------------ 로비

export function lobbyScreen(s: StateView, ctx: ViewCtx) {
  const players = orderedPlayers(s);
  const me = s.players[ctx.me];
  const isHost = s.hostId === ctx.me;
  const taken = new Set(players.filter((p) => p.id !== ctx.me).map((p) => p.color));

  const slots = Array.from({ length: MAX_PLAYERS }, (_, i) => {
    const p = players[i];
    if (!p) return `<li class="slot empty">기다리는 중…</li>`;
    const status = p.isHost ? '<span class="status host">호스트</span>' : p.ready ? '<span class="status ok">준비 완료</span>' : '<span class="status">대기</span>';
    const remove =
      isHost && p.isBot
        ? `<button class="mini" data-action="removeBot" data-id="${p.id}">빼기</button>`
        : isHost && !p.isHost
          ? `<button class="mini kick" data-action="kick" data-id="${p.id}" data-name="${esc(p.nickname)}">내보내기</button>`
          : "";
    return `<li class="slot ${p.ready || p.isHost ? "ready" : ""}">${nameTag(p, ctx.me)} ${status} ${remove}</li>`;
  }).join("");

  const swatches = PLAYER_COLORS.map(
    (c, i) =>
      `<button class="swatch ${me?.color === i ? "sel" : ""}" style="background:${c.hex}" data-action="color" data-color="${i}" ${
        taken.has(i) ? "disabled" : ""
      } aria-label="${c.name}"></button>`,
  ).join("");

  const nonHostReady = players.filter((p) => !p.isHost && p.connected).every((p) => p.ready);

  return `
  <div class="lobby">
    <section class="panel">
      <div class="code-box">
        <div class="room-name">${esc(s.name)}</div>
        <div class="label">방 코드</div>
        <div class="code">${esc(s.code)}</div>
        <input class="share" readonly value="${esc(ctx.shareUrl)}" data-action="selectShare" />
        <button class="mini" data-action="share">링크 공유</button>
      </div>
      <ul class="slots">${slots}</ul>
      <div class="me-controls">
        <div class="swatches">${swatches}</div>
        <div class="row">
          <button data-action="rename">이름 변경</button>
          ${!isHost ? `<button class="${me?.ready ? "" : "primary"}" data-action="ready">${me?.ready ? "준비 취소" : "준비"}</button>` : ""}
          <button class="ghost" data-action="leave">나가기</button>
        </div>
      </div>
    </section>
    <section class="panel settings">
      ${settingsBlock(s, isHost)}
      ${
        isHost
          ? `<div class="row">
              <button data-action="addBot" ${players.length >= MAX_PLAYERS ? "disabled" : ""}>봇 추가</button>
              <button class="primary big" data-action="start" ${nonHostReady ? "" : "disabled"}>시작</button>
            </div>
            ${nonHostReady ? "" : '<p class="hint">모두 준비하면 시작할 수 있어요</p>'}`
          : `<p class="hint">호스트가 설정하고 시작합니다</p>`
      }
    </section>
  </div>`;
}

function settingsBlock(s: StateView, isHost: boolean) {
  const st = s.settings;
  const dis = isHost ? "" : "disabled";
  const rounds = ROUND_OPTIONS.map(
    (n) => `<button class="seg ${st.rounds === n ? "sel" : ""}" data-action="rounds" data-n="${n}" ${dis}>${n}판</button>`,
  ).join("");
  const games = MINIGAMES.map(
    (m) => `<label class="check ${st.randomGames ? "muted" : ""}">
      <input type="checkbox" data-action="toggleGame" data-id="${m.id}" ${st.minigames.includes(m.id) ? "checked" : ""} ${
        isHost && !st.randomGames ? "" : "disabled"
      } />
      ${esc(m.name)} <span class="tag">${MODE_LABEL[m.mode]}</span>
    </label>`,
  ).join("");
  return `
    <h3>설정</h3>
    <div class="setting"><span>판 수</span><div class="segs">${rounds}</div></div>
    <div class="setting"><span>미니게임</span>
      <label class="switch"><input type="checkbox" data-action="random" ${st.randomGames ? "checked" : ""} ${dis}/> 랜덤(전부)</label>
    </div>
    <div class="games">${games}</div>
    <div class="setting"><span>마지막 판 2배</span>
      <label class="switch"><input type="checkbox" data-action="doubleLast" ${st.doubleLast ? "checked" : ""} ${dis}/> 켜기</label>
    </div>`;
}

// ------------------------------------------------------------------ 판 진행

function roundBadge(s: StateView) {
  return `<div class="round-badge">${s.round} / ${s.totalRounds}판${s.doubleRound ? ' <span class="double">점수 2배!</span>' : ""}</div>`;
}

function assignment(s: StateView, me: string) {
  const info = getMinigameInfo(s.gameId);
  const players = orderedPlayers(s);
  if (info?.mode === "2v2") {
    return `<div class="teams">${[0, 1]
      .map(
        (t) => `<div class="team" style="border-color:${TEAM_COLORS[t]}"><b style="color:${TEAM_COLORS[t]}">${TEAM_NAMES[t]}</b>
        ${players
          .filter((p) => p.team === t)
          .map((p) => `<div>${nameTag(p, me)}</div>`)
          .join("")}</div>`,
      )
      .join('<div class="vs">VS</div>')}</div>`;
  }
  if (info?.mode === "1v3") {
    const solo = players.filter((p) => p.role === "solo");
    const trio = players.filter((p) => p.role === "trio");
    return `<div class="teams"><div class="team solo"><b>혼자</b>${solo.map((p) => `<div>${nameTag(p, me)}</div>`).join("")}</div>
      <div class="vs">VS</div><div class="team"><b>셋</b>${trio.map((p) => `<div>${nameTag(p, me)}</div>`).join("")}</div></div>`;
  }
  return "";
}

export function introScreen(s: StateView, ctx: ViewCtx) {
  const info = getMinigameInfo(s.gameId);
  return `
  <div class="panel center intro">
    ${roundBadge(s)}
    <div class="mode">${info ? MODE_LABEL[info.mode] : ""}</div>
    <h2>${esc(info?.name ?? s.gameId)}</h2>
    <p class="desc">${esc(info?.description ?? "")}</p>
    ${info ? `<p class="howto">조작: ${esc(info.howTo)}</p>` : ""}
    ${assignment(s, ctx.me)}
    <p class="hint">${secs(ctx.remainingMs)}초 뒤 시작</p>
  </div>`;
}

export function countdownScreen(s: StateView, ctx: ViewCtx) {
  const n = secs(ctx.remainingMs);
  const info = getMinigameInfo(s.gameId);
  return `<div class="countdown"><div class="num">${n > 0 ? n : "시작!"}</div>${myRole(s, ctx.me)}${
    info ? `<div class="my-role small">${esc(info.howTo)}</div>` : ""
  }</div>`;
}

function myRole(s: StateView, me: string) {
  const p = s.players[me];
  const mode = getMinigameInfo(s.gameId)?.mode;
  if (!p || mode === "ffa" || !mode) return "";
  if (mode === "2v2" && p.team >= 0) return `<div class="my-role" style="color:${TEAM_COLORS[p.team]}">나는 ${TEAM_NAMES[p.team]}</div>`;
  if (p.role === "solo") return `<div class="my-role">나는 혼자!</div>`;
  if (p.role === "trio") return `<div class="my-role">나는 셋 쪽</div>`;
  return "";
}

export function playingScreen(s: StateView, ctx: ViewCtx) {
  if (s.gameId === "sumo") return sumoHud(s, ctx);
  if (s.gameId === "crown") return crownHud(s, ctx);
  if (s.gameId === "bomb") return bombHud(s, ctx);
  if (s.gameId === "fake") return fakeHud(s, ctx);
  if (s.gameId === "memory") return memoryHud(s, ctx);
  if (s.gameId === "sandwich") return sandwichHud(s, ctx);
  if (s.gameId === "snow") return snowHud(s, ctx);
  if (s.gameId === "dodge" || s.gameId === "crumble") return dodgeHud(s, ctx);
  return `<div class="hud"><div class="timer">${secs(ctx.remainingMs)}</div></div>`;
}

function scoreChips(s: StateView, me: string, unit: string) {
  return orderedPlayers(s)
    .sort((a, b) => b.value - a.value)
    .map(
      (p) =>
        `<div class="chip ${p.id === me ? "mine" : ""} ${p.stun ? "stunned" : ""}"><span class="dot" style="background:${colorHex(p)}"></span>${esc(
          p.nickname,
        )}<b>${p.value}${unit}</b></div>`,
    )
    .join("");
}

function snowHud(s: StateView, ctx: ViewCtx) {
  const me = s.players[ctx.me];
  const chips = orderedPlayers(s)
    .sort((a, b) => b.value - a.value)
    .map((p) => {
      const hearts = p.flag === "out" ? '<span class="bad">아웃</span>' : `<span class="hp">${"❄".repeat(Math.max(0, p.react))}<span class="lost">${"❄".repeat(Math.max(0, 3 - p.react))}</span></span>`;
      return `<div class="chip ${p.id === ctx.me ? "mine" : ""} ${p.flag === "out" ? "stunned" : ""}"><span class="dot" style="background:${colorHex(p)}"></span>${esc(
        p.nickname,
      )} ${hearts}<b>${p.value}점</b></div>`;
    })
    .join("");
  let banner = "";
  if (me?.flag === "out") banner = '<div class="banner bad">아웃! 관전 중</div>';
  else if (me?.flag === "frozen") banner = '<div class="banner neutral">꽁꽁! 1.5초 얼음 (무적)</div>';
  else if (me?.flag === "windup") banner = '<div class="banner good">원기옥!!</div>';
  else if (me?.role === "snow") banner = '<div class="banner good">조준하고 던지기!</div>';
  else banner = '<div class="banner neutral">눈덩이를 주워!</div>';
  return `
  <div class="game-hud snow">
    <div class="hud-top">
      <div class="timer">${secs(ctx.remainingMs)}</div>
      <div class="chips">${chips}</div>
    </div>
    ${banner}
  </div>`;
}

function secretCard(ctx: ViewCtx, big: boolean) {
  const sc = ctx.secret;
  if (!sc) return `<div class="secret ${big ? "big" : ""}">비밀 지시를 받는 중…</div>`;
  if (sc.role === "fake") {
    return `<div class="secret fake ${big ? "big" : ""}"><b>당신은 가짜!</b>${
      big ? "<p>색깔을 몰라요. 다른 사람들을 따라다니며 들키지 마세요!</p>" : ""
    }</div>`;
  }
  const pad = FAKE_PADS[sc.color ?? 0];
  return `<div class="secret ${big ? "big" : ""}" style="border-color:${pad.hex}"><b style="color:${pad.hex}">${pad.name} 발판</b>${
    big ? "<p>끝날 때 이 발판 위에 서 있어야 해요. 너무 티 내면 가짜가 따라와요!</p>" : ""
  }</div>`;
}

function fakeHud(s: StateView, ctx: ViewCtx) {
  // 서버 시각 = phaseEndsAt - remainingMs. gameT0에는 지금 단계가 끝나는 서버 시각이 들어 있음
  const serverNow = s.phaseEndsAt - ctx.remainingMs;
  const left = Math.max(0, Math.ceil((s.gameT0 - serverNow) / 1000));
  const players = orderedPlayers(s);
  if (s.cue === "brief") {
    return `<div class="game-hud fake"><div class="center-card">${secretCard(ctx, true)}<div class="hint">${left}초 뒤 시작</div></div></div>`;
  }
  if (s.cue === "move") {
    return `<div class="game-hud fake"><div class="hud-top"><div class="timer">${left}</div>${secretCard(ctx, false)}</div></div>`;
  }
  if (s.cue === "vote") {
    const iVoted = s.players[ctx.me]?.flag === "voted";
    const buttons = players
      .filter((p) => p.id !== ctx.me)
      .map(
        (p) => `<button class="vote-btn" data-action="vote" data-id="${p.id}"><span class="dot" style="background:${colorHex(p)}"></span>${esc(p.nickname)}${
          p.flag === "voted" ? ' <span class="tag">투표함</span>' : ""
        }</button>`,
      )
      .join("");
    return `<div class="game-hud fake vote"><div class="panel center vote-panel">
      <h2>누가 가짜일까?</h2>${secretCard(ctx, false)}
      <div class="vote-list">${buttons}</div>
      <p class="hint">${iVoted ? "투표했어요. 바꾸려면 다시 누르세요." : "가짜 같은 사람을 누르세요."} ${left}초</p>
    </div></div>`;
  }
  // 결과 공개
  let info: FakeReveal | null = null;
  try {
    info = JSON.parse(s.gameData) as FakeReveal;
  } catch {
    info = null;
  }
  if (!info) return `<div class="game-hud fake"></div>`;
  const fake = s.players[info.fake];
  const pad = FAKE_PADS[info.color];
  const tally = players
    .map((p) => {
      const n = Object.values(info!.votes).filter((t) => t === p.id).length;
      return `<div class="tally ${p.id === info!.fake ? "is-fake" : ""}"><span class="dot" style="background:${colorHex(p)}"></span>${esc(p.nickname)} <b>${n}표</b>${
        p.id === info!.fake ? " 🎭" : ""
      }</div>`;
    })
    .join("");
  return `<div class="game-hud fake"><div class="panel center vote-panel">
    <h2>${info.caught ? "가짜를 잡았다!" : "가짜가 빠져나갔다!"}</h2>
    <p>가짜는 <b>${esc(fake?.nickname ?? "?")}</b>, 정답 발판은 <b style="color:${pad.hex}">${pad.name}</b></p>
    ${tally}
  </div></div>`;
}

function bombHud(s: StateView, ctx: ViewCtx) {
  const me = s.players[ctx.me];
  const holder = orderedPlayers(s).find((p) => p.role === "bomb");
  const chips = orderedPlayers(s)
    .map(
      (p) =>
        `<div class="chip ${p.id === ctx.me ? "mine" : ""} ${p.flag === "boom" ? "stunned" : ""}"><span class="dot" style="background:${colorHex(p)}"></span>${
          p.role === "bomb" ? "💣 " : ""
        }${esc(p.nickname)}${p.flag === "boom" ? ' <span class="bad">펑!</span>' : ""}</div>`,
    )
    .join("");
  let banner = "";
  if (me?.flag === "boom") banner = '<div class="banner bad">펑! 탈락… 관전 중</div>';
  else if (me?.role === "bomb") banner = `<div class="banner bad ${me.react ? "pulse" : ""}">폭탄을 들고 있어요! 부딪혀서 넘겨!</div>`;
  else if (holder) banner = `<div class="banner neutral">${esc(holder.nickname)}한테서 도망쳐!</div>`;
  else banner = '<div class="banner neutral">다음 폭탄이 곧 나와요…</div>';
  return `
  <div class="game-hud bomb">
    <div class="hud-top">
      <div class="timer">${secs(ctx.remainingMs)}</div>
      <div class="chips">${chips}</div>
    </div>
    ${banner}
  </div>`;
}

function crownHud(s: StateView, ctx: ViewCtx) {
  const goal = Number(s.gameText) || 20;
  const players = orderedPlayers(s).sort((a, b) => b.value - a.value);
  const holder = players.find((p) => p.role === "crown");
  const me = s.players[ctx.me];
  const rows = players
    .map(
      (p) => `<div class="crown-row ${p.id === ctx.me ? "mine" : ""}">
        <span class="who"><span class="dot" style="background:${colorHex(p)}"></span>${p.role === "crown" ? "👑 " : ""}${esc(p.nickname)}</span>
        <div class="bar"><div style="width:${Math.min(100, (p.value / goal) * 100)}%;background:${colorHex(p)}"></div></div>
        <b>${p.value}</b>
      </div>`,
    )
    .join("");
  let banner = "";
  if (me?.role === "crown") banner = '<div class="banner good">왕관 획득! 버텨!</div>';
  else if (me?.stun) banner = '<div class="banner bad">쿵!</div>';
  else if (holder) banner = `<div class="banner neutral">${esc(holder.nickname)} 들이받아!</div>`;
  else banner = '<div class="banner neutral">왕관을 주워!</div>';
  return `
  <div class="game-hud crown">
    <div class="hud-top">
      <div class="timer">${secs(ctx.remainingMs)}</div>
      <div class="crown-board"><div class="goal">${goal}초 먼저 채우면 승리</div>${rows}</div>
    </div>
    ${banner}
  </div>`;
}

function sumoHud(s: StateView, ctx: ViewCtx) {
  const me = s.players[ctx.me];
  const chips = orderedPlayers(s)
    .map(
      (p) =>
        `<div class="chip ${p.id === ctx.me ? "mine" : ""} ${p.flag === "fell" ? "stunned" : ""}"><span class="dot" style="background:${colorHex(p)}"></span>${esc(
          p.nickname,
        )}${p.flag === "fell" ? ' <span class="bad">탈락</span>' : ""}${p.value ? `<b>${p.value}KO</b>` : ""}</div>`,
    )
    .join("");
  let banner = "";
  if (me?.flag === "falling") banner = '<div class="banner bad">으아아 떨어진다…!</div>';
  else if (me?.flag === "fell") banner = '<div class="banner bad">풍덩! 관전 중</div>';
  else if (me?.stun) banner = '<div class="banner bad">으악!</div>';
  return `
  <div class="game-hud sumo">
    <div class="hud-top">
      <div class="timer">${secs(ctx.remainingMs)}</div>
      <div class="chips">${chips}</div>
    </div>
    ${banner}
  </div>`;
}

function dodgeHud(s: StateView, ctx: ViewCtx) {
  const me = s.players[ctx.me];
  const chips = orderedPlayers(s)
    .map(
      (p) =>
        `<div class="chip ${p.id === ctx.me ? "mine" : ""} ${p.flag === "fell" ? "stunned" : ""}"><span class="dot" style="background:${colorHex(p)}"></span>${esc(
          p.nickname,
        )}${p.flag === "fell" || p.flag === "sawed" ? ` <span class="bad">탈락 ${p.value}초</span>` : ""}</div>`,
    )
    .join("");
  let banner = "";
  if (me?.flag === "falling") banner = '<div class="banner bad">으아아 떨어진다…!</div>';
  else if (me?.flag === "sawed") banner = `<div class="banner bad">톱날에 닿았어요! ${me.value}초 버팀</div>`;
  else if (me?.flag === "fell") banner = `<div class="banner bad">떨어졌어요! ${me.value}초 버팀</div>`;
  else if (me?.stun) banner = '<div class="banner bad">쾅!</div>';
  else if (s.gameId === "crumble" && s.phaseEndsAt && ctx.remainingMs > 39000) banner = '<div class="banner neutral">밟은 타일은 금이 가고, 두 번째로 밟으면 무너져요!</div>';
  return `
  <div class="game-hud dodge">
    <div class="hud-top">
      <div class="timer">${secs(ctx.remainingMs)}</div>
      <div class="chips">${chips}</div>
    </div>
    ${banner}
  </div>`;
}

function sandwichHud(s: StateView, ctx: ViewCtx) {
  let d: SandwichData | null = null;
  try {
    d = JSON.parse(s.gameData) as SandwichData;
  } catch {
    /* 아직 없음 */
  }
  if (!d?.recipes) return `<div class="game-hud sandwich"></div>`;
  const me = s.players[ctx.me];
  const myTeam = me?.team ?? -1;
  const row = (t: 0 | 1) => {
    const done = d!.stacks[t];
    const cells = d!.recipes[t]
      .map((id, i) => `<span class="ing ${i < done ? "done" : i === done ? "next" : ""}" title="${ingredient(id).name}">${ingredient(id).emoji}</span>`)
      .join("");
    const members = orderedPlayers(s)
      .filter((p) => p.team === t)
      .map((p) => `<span class="dot" style="background:${colorHex(p)}"></span>${esc(p.nickname)}`)
      .join(" ");
    return `<div class="recipe ${t === myTeam ? "mine" : ""}" style="border-color:${TEAM_COLORS[t]}">
      <div class="who"><b style="color:${TEAM_COLORS[t]}">${TEAM_NAMES[t]}${t === myTeam ? " (우리)" : ""}</b> ${members} <b class="cnt">${done}/${d!.recipes[t].length}</b></div>
      <div class="cells">${cells}</div></div>`;
  };
  const carrying = d.carry[ctx.me];
  let banner = "";
  if (d.winner !== undefined) {
    banner = d.winner === "draw" ? '<div class="banner neutral">무승부!</div>' : d.winner === myTeam ? '<div class="banner good">완성! 우리 팀 승리 🥪</div>' : `<div class="banner bad">${TEAM_NAMES[d.winner]} 완성…</div>`;
  } else if (me?.stun) banner = '<div class="banner bad">쾅! 떨어뜨렸다</div>';
  else if (carrying && myTeam >= 0) {
    const need = d.recipes[myTeam as 0 | 1][d.stacks[myTeam as 0 | 1]];
    const ok = carrying === need;
    banner = `<div class="banner ${ok ? "good" : "neutral"}">${ingredient(carrying).emoji} 들고 있음 ${ok ? "→ 우리 조리대로!" : "(지금 필요한 게 아니에요, 집기로 내려놓기)"}</div>`;
  } else if (myTeam >= 0) {
    const need = d.recipes[myTeam as 0 | 1][d.stacks[myTeam as 0 | 1]];
    if (need) banner = `<div class="banner neutral">다음 재료: ${ingredient(need).emoji} ${ingredient(need).name}</div>`;
  }
  return `<div class="game-hud sandwich">
    <div class="hud-top"><div class="timer">${secs(ctx.remainingMs)}</div><div class="recipes">${row(0)}${row(1)}</div></div>
    ${banner}
  </div>`;
}

let artCache = { seed: -1, svg: "", name: "" };

function memoryHud(s: StateView, ctx: ViewCtx) {
  let d: MemoryData | null = null;
  try {
    d = JSON.parse(s.gameData) as MemoryData;
  } catch {
    /* 아직 없음 */
  }
  const serverNow = s.phaseEndsAt - ctx.remainingMs;
  const left = Math.max(0, Math.ceil((s.gameT0 - serverNow) / 1000));
  const chips = orderedPlayers(s)
    .sort((a, b) => b.value - a.value)
    .map(
      (p) =>
        `<div class="chip ${p.id === ctx.me ? "mine" : ""}"><span class="dot" style="background:${colorHex(p)}"></span>${esc(p.nickname)}${
          p.flag === "right" ? ' <span class="ok">⭕</span>' : p.flag === "wrong" ? ' <span class="bad">❌</span>' : ""
        }<b>${p.value}</b></div>`,
    )
    .join("");
  if (!d) return `<div class="game-hud memory"></div>`;
  if (d.stage === "show" && d.seed !== undefined) {
    if (artCache.seed !== d.seed) artCache = { seed: d.seed, svg: memoryArt(d.seed), name: memoryThemeName(d.seed) };
    return `<div class="game-hud memory"><div class="memory-show">
      <div class="memory-title"><span class="memory-theme">${esc(artCache.name)}</span> 잘 외워 두세요! <b>${left}</b></div>
      ${artCache.svg}
      <div class="memory-sub">색깔, 개수, 숫자, 시계까지 전부 문제로 나와요</div>
    </div></div>`;
  }
  const me = s.players[ctx.me];
  let result = "";
  if (d.stage === "answer") {
    const mine = me?.flag === "right" ? '<span class="good-t">정답!</span>' : me?.flag === "wrong" ? '<span class="bad-t">땡!</span>' : "";
    result = `<div class="memory-answer ${d.answer ? "o" : "x"}">정답은 ${d.answer ? "⭕ O" : "❌ X"} ${mine}</div>`;
  }
  const qText = d.text ? `<div class="memory-q"><span class="qn">Q${d.q + 1}/${d.total}</span>${esc(d.text)}</div>` : "";
  return `<div class="game-hud memory">
    <div class="hud-top">
      <div class="timer">${d.stage === "ask" ? left : ""}</div>
      <div class="chips">${chips}</div>
    </div>
    ${qText}
    ${result || (d.stage === "ask" ? '<div class="memory-hint"><span class="o">⭕ 맞다 = 왼쪽</span><span class="x">❌ 아니다 = 오른쪽</span></div>' : "")}
  </div>`;
}

/** 연습 라운지: 실제 게임 화면 위에 설명과 준비 현황 */
export function practiceScreen(s: StateView, ctx: ViewCtx) {
  const info = getMinigameInfo(s.gameId);
  const players = orderedPlayers(s);
  const readyCount = players.filter((p) => p.practiceReady || p.isBot).length;
  const chips = players
    .map(
      (p) => `<span class="ready-chip ${p.practiceReady ? "on" : ""}"><span class="dot" style="background:${colorHex(p)}"></span>${esc(p.nickname)} ${
        p.practiceReady ? "✓" : "…"
      }</span>`,
    )
    .join("");
  // 게임 HUD는 그대로 보여 주되 타이머는 숨김 (연습이라)
  const hud = playingScreen(s, ctx).replace(/<div class="timer">[^<]*<\/div>/, "");
  // 처음 10초는 설명을 크게, 그 뒤엔 작게 접어서 게임 화면을 덜 가림
  const compact = ctx.remainingMs < PHASE_MS.practice - 10000;
  return `${hud}
  <div class="practice-card ${compact ? "compact" : ""}">
    <div class="practice-title">${roundBadge(s)} <b>${esc(info?.name ?? "")}</b> <span class="tag">${info ? MODE_LABEL[info.mode] : ""}</span> <span class="practice-tag">연습 중 · 점수 없음</span></div>
    <p class="practice-desc">${esc(info?.description ?? "")}</p>
    <p class="practice-howto">조작: ${esc(info?.howTo ?? "")}</p>
    <div class="ready-row">${chips}</div>
    <p class="hint">${readyCount}/${players.length}명 준비 · 모두 준비하면 바로 시작 (${secs(ctx.remainingMs)}초 뒤 자동 시작)</p>
  </div>`;
}

export function roundResultScreen(s: StateView, ctx: ViewCtx) {
  const unit = getMinigameInfo(s.gameId)?.valueUnit ?? "";
  const players = orderedPlayers(s).sort((a, b) => b.total - a.total);
  const rows = players
    .map(
      (p) =>
        `<tr><td>${nameTag(p, ctx.me)}</td><td class="dim">${s.gameId === "snow" ? `${p.value}점${p.flag === "out" ? " (아웃)" : ""}` : s.gameId === "fake" ? (s.gameData.includes(`"fake":"${p.id}"`) ? "가짜 🎭" : "진짜") : s.gameId === "sandwich" ? (p.team >= 0 ? `${TEAM_NAMES[p.team]} ${p.value}층` : "") : s.gameId === "dodge" || s.gameId === "crumble" ? (p.flag === "fell" || p.flag === "sawed" ? `${p.value}초에 탈락` : "끝까지 생존") : `${p.value}${unit}`}</td><td class="plus">+${p.roundPoints}</td><td class="total">${p.total}</td></tr>`,
    )
    .join("");
  const last = s.round >= s.totalRounds;
  return `
  <div class="panel center result">
    ${roundBadge(s)}
    <h2>${esc(getMinigameInfo(s.gameId)?.name ?? "")} 결과</h2>
    <table><thead><tr><th>이름</th><th>기록</th><th>얻은 점수</th><th>총점</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="hint">${last ? "최종 결과까지" : "다음 판까지"} ${secs(ctx.remainingMs)}초</p>
  </div>`;
}

export function finalScreen(s: StateView, ctx: ViewCtx) {
  const isHost = s.hostId === ctx.me;
  const medal = ["", "🥇", "🥈", "🥉", "4"];
  const rows = s.ranking
    .map((id) => s.players[id])
    .filter(Boolean)
    .map(
      (p) =>
        `<li class="rank-${p.rank}"><span class="place">${medal[p.rank] ?? p.rank}</span>${nameTag(p, ctx.me)}<span class="score">${p.total}점</span><span class="sub">1등 ${p.firsts}번</span></li>`,
    )
    .join("");
  const winner = s.players[s.ranking[0]];
  return `
  <div class="panel center final">
    <h2>최종 순위</h2>
    ${winner ? `<p class="winner">${esc(winner.nickname)} 우승!</p>` : ""}
    <ol class="podium">${rows}</ol>
    <p class="hint">동점이면 1등 횟수, 그다음 마지막 판 점수로 정합니다</p>
    <div class="row">
      ${isHost ? '<button class="primary big" data-action="backToLobby">한 번 더 (로비로)</button>' : '<p class="hint">호스트가 다음 게임을 시작할 수 있어요</p>'}
      <button class="ghost" data-action="leave">나가기</button>
    </div>
  </div>`;
}

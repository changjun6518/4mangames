// 서버와 클라이언트가 같이 쓰는 상수, 미니게임 목록, 메시지 타입.
// 게임 로직은 여기 두지 않습니다(서버 전용).

export const ROOM_NAME = "party";
export const MAX_PLAYERS = 4;
export const ROUND_OPTIONS = [5, 10, 15] as const;
export const RECONNECT_SECONDS = 30;

/** 방 코드에 쓰는 글자 (헷갈리는 I, O 제외) */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const CODE_LENGTH = 4;

export const PLAYER_COLORS = [
  { name: "빨강", hex: "#ff5a5f" },
  { name: "파랑", hex: "#3d8bff" },
  { name: "초록", hex: "#2ec27e" },
  { name: "노랑", hex: "#ffc93c" },
  { name: "보라", hex: "#a66bff" },
  { name: "주황", hex: "#ff8c42" },
] as const;

/** 2대2 팀 색 (팀 0, 팀 1) */
export const TEAM_COLORS = ["#ff5a5f", "#3d8bff"] as const;
export const TEAM_NAMES = ["빨강팀", "파랑팀"] as const;

/** 한 판의 단계별 시간(ms) */
export const PHASE_MS = {
  intro: 3000,
  countdown: 3000,
  roundResult: 5000,
} as const;

export type GameMode = "ffa" | "2v2" | "1v3";

export const MODE_LABEL: Record<GameMode, string> = {
  ffa: "개인전",
  "2v2": "2대2",
  "1v3": "1대3",
};

export type Controls = "tap" | "joystick" | "joystick+button";

export interface MinigameInfo {
  id: string;
  name: string;
  mode: GameMode;
  /** 설명 카드에 보이는 규칙 */
  description: string;
  /** 설명 카드의 조작 안내 */
  howTo: string;
  controls: Controls;
  /** 이 미니게임을 할 수 있는 최소 인원 */
  minPlayers: number;
  /** 결과 화면에서 player.value 뒤에 붙는 단위 */
  valueUnit: string;
}

export const MINIGAMES: MinigameInfo[] = [
  {
    id: "obstacle-race",
    name: "추격 레이스",
    mode: "ffa",
    description: "뒤에서 거대한 롤러가 쫓아와요! 장애물을 피해 결승선까지 달리세요. 롤러에 깔리거나 떨어지면 탈락.",
    howTo: "방향키/WASD 이동, 스페이스 점프 (폰: 왼쪽 끌기 + 점프 버튼)",
    controls: "joystick+button",
    minPlayers: 1,
    valueUnit: "등",
  },
  {
    id: "lightning",
    name: "번개 반응",
    mode: "ffa",
    description: "하늘이 번쩍이면 가장 먼저 탭! 천둥만 치고 번개가 없을 때 누르면 그 라운드 실격. 3라운드.",
    howTo: "스페이스바 또는 화면 탭",
    controls: "tap",
    minPlayers: 1,
    valueUnit: "점",
  },
  {
    id: "coin-rain",
    name: "코인 소나기",
    mode: "ffa",
    description: "하늘에서 떨어지는 코인을 주우세요. 빨간 표시는 폭탄! 맞으면 2초 기절하고 코인 절반을 떨굽니다.",
    howTo: "방향키/WASD로 이동 (폰: 화면을 누른 채 끌기)",
    controls: "joystick",
    minPlayers: 1,
    valueUnit: "개",
  },
];

/** 경기장(원형) 반지름과 캐릭터 반지름. 서버 판정과 클라 그리기가 같이 씀 */
export const ARENA_RADIUS = 6;
export const PLAYER_RADIUS = 0.5;

export function getMinigameInfo(id: string): MinigameInfo | undefined {
  return MINIGAMES.find((m) => m.id === id);
}

/** 상태의 phase 값 */
export type Phase = "lobby" | "intro" | "countdown" | "playing" | "roundResult" | "final";

/** 클라이언트 → 서버 메시지 */
export interface ClientMessages {
  setProfile: { nickname?: string; color?: number };
  ready: { ready: boolean };
  settings: {
    rounds?: number;
    randomGames?: boolean;
    minigames?: string[];
    doubleLast?: boolean;
  };
  start: Record<string, never>;
  /** at: 내가 추정한 서버 시각(ms). 반응 게임 지연 보정용 */
  tap: { at?: number };
  /** 조이스틱 방향 (길이 0~1). 화면 오른쪽 = +x, 화면 아래쪽 = +z */
  move: { x: number; z: number };
  /** 버튼 (대시 등) */
  action: Record<string, never>;
  addBot: Record<string, never>;
  removeBot: { id: string };
  backToLobby: Record<string, never>;
  ping: { t: number };
}

/** 서버 → 클라이언트 메시지 */
export interface ServerMessages {
  pong: { t: number; server: number };
  error: { message: string };
}

export interface JoinOptions {
  nickname: string;
  color?: number;
}

export function sanitizeNickname(raw: unknown): string {
  const s = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 10);
  return s || "플레이어";
}

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z]/g, "").slice(0, CODE_LENGTH);
}

export * from "./race.ts";

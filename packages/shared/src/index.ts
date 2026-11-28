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

export interface MinigameInfo {
  id: string;
  name: string;
  mode: GameMode;
  /** 설명 카드에 보이는 한 줄 규칙 */
  description: string;
  /** 이 미니게임을 할 수 있는 최소 인원 */
  minPlayers: number;
  /** 1단계용 테스트 라운드인지 */
  dummy: boolean;
}

export const MINIGAMES: MinigameInfo[] = [
  {
    id: "tap-race",
    name: "먼저 20번 탭",
    mode: "ffa",
    description: "버튼을 가장 먼저 20번 누르면 1등!",
    minPlayers: 1,
    dummy: true,
  },
  {
    id: "team-tap",
    name: "팀 합계 탭",
    mode: "2v2",
    description: "10초 동안 우리 팀이 누른 횟수를 합쳐서 더 많은 팀이 승리",
    minPlayers: 2,
    dummy: true,
  },
  {
    id: "solo-tap",
    name: "혼자 대 셋 연타",
    mode: "1v3",
    description: "혼자인 사람은 한 번이 세 번으로 쳐져요. 10초 뒤 더 많은 쪽이 승리",
    minPlayers: 2,
    dummy: true,
  },
];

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
  tap: Record<string, never>;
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

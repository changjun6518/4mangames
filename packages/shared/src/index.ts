// 서버와 클라이언트가 같이 쓰는 상수, 미니게임 목록, 메시지 타입.
// 게임 로직은 여기 두지 않습니다(서버 전용).

export const ROOM_NAME = "party";
export const MAX_PLAYERS = 4;
export const ROUND_OPTIONS = [5, 10, 15] as const;
/** 연결이 끊겨도 자리를 지켜 주는 시간(초). 카톡으로 링크 공유하고 돌아오는 정도는 버팀 */
export const RECONNECT_SECONDS = 120;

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
  /** 연습 라운지: 모두 준비완료를 누르거나 이 시간이 지나면 시작 */
  practice: 60000,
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

export type Controls = "tap" | "joystick" | "joystick+button" | "joystick+2";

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
  /** 폰 화면 버튼 이름 (첫째 버튼) */
  actionLabel?: string;
  /** 버튼 두 개 모드의 둘째 버튼 이름 (기본 "방어") */
  actionLabel2?: string;
  /** 걷는 속도 (내 캐릭터를 화면에서 먼저 움직이는 예측용, 서버 값과 같게) */
  moveSpeed?: number;
  /** 버튼을 눌렀을 때 화면에서 바로 보여 줄 동작 */
  actionFx?: { a?: "dash" | "jump"; b?: "block" };
}

export const MINIGAMES: MinigameInfo[] = [
  {
    id: "dodge",
    name: "굴러온다!",
    mode: "ffa",
    description: "앞쪽 하늘에서 바위, 통나무, 구멍 뚫린 벽이 떨어져 굴러와요! 바위는 옆으로 피하고, 통나무는 점프로 넘고, 벽은 틈으로 빠져나가세요. 맞으면 뒤로 튕겨 나가고, 바닥 밖으로 떨어지면 탈락.",
    howTo: "방향키/WASD 이동, 스페이스 점프 (폰: 왼쪽 끌기 + 점프 버튼)",
    controls: "joystick+button",
    minPlayers: 1,
    valueUnit: "초",
    moveSpeed: 5.8,
    actionFx: { a: "jump" },
    actionLabel: "점프",
  },
  {
    id: "bomb",
    name: "폭탄 돌리기",
    mode: "ffa",
    description: "폭탄을 든 사람이 다른 사람과 부딪히면 폭탄이 넘어가요. 언제 터질지는 아무도 몰라요! 터질 때 들고 있으면 탈락. 마지막까지 남으면 승리.",
    howTo: "방향키/WASD 이동, 스페이스 대시 (폰: 끌기 + 대시 버튼)",
    controls: "joystick+button",
    minPlayers: 2,
    valueUnit: "",
    moveSpeed: 5,
    actionFx: { a: "dash" },
    actionLabel: "대시",
  },
  {
    id: "crumble",
    name: "무너지는 바닥",
    mode: "ffa",
    description: "밟은 타일은 잠깐 흔들리다 떨어져요! 돌진으로 상대를 구멍 쪽으로 밀어내세요. 20초가 지나면 바깥 타일도 저절로 무너집니다. 마지막까지 남으면 승리.",
    howTo: "방향키/WASD 이동, 스페이스 돌진 (폰: 끌기 + 돌진 버튼)",
    controls: "joystick+button",
    minPlayers: 1,
    valueUnit: "초",
    moveSpeed: 4.6,
    actionFx: { a: "dash" },
    actionLabel: "돌진",
  },
  {
    id: "fake",
    name: "가짜 찾기",
    mode: "ffa",
    description: "한 명만 몰래 가짜예요! 진짜들은 비밀 색깔 발판을 받고, 가짜는 색을 몰라요. 15초 동안 움직인 뒤 가짜를 투표로 찾아내세요. 가짜는 들키지 않으면 승리!",
    howTo: "방향키/WASD 이동, 투표는 화면의 이름을 눌러서",
    controls: "joystick",
    minPlayers: 3,
    valueUnit: "",
    moveSpeed: 4.8,
    actionFx: {},
  },
  {
    id: "memory",
    name: "기억력 O/X",
    mode: "ffa",
    description: "엄청 복잡한 그림이 10초 동안 나와요. 잘 외워 두세요! 그다음 문제 4개가 나오면 맞다고 생각하면 왼쪽 O, 아니면 오른쪽 X 쪽에 서 있으세요. 몸으로 밀어내기도 돼요. 많이 맞힌 사람이 승리.",
    howTo: "방향키/WASD 이동 (폰: 끌기). 왼쪽 = O, 오른쪽 = X",
    controls: "joystick",
    minPlayers: 1,
    valueUnit: "개 맞힘",
    moveSpeed: 5,
    actionFx: {},
  },
  {
    id: "sandwich",
    name: "샌드위치 만들기",
    mode: "2v2",
    description: "주방 양쪽 끝이 각 팀 조리대예요. 가운데 테이블에 놓인 재료를 집어서 우리 조리대로 가져가 레시피 순서대로 쌓으세요! 테이블은 못 지나가니 길목을 막을 수 있어요. 돌진으로 들이받으면 상대가 든 재료를 떨어뜨려요. 먼저 완성하는 팀이 승리.",
    howTo: "방향키/WASD 이동, J(또는 스페이스) 돌진, K(또는 Shift) 집기/내려놓기 (폰: 끌기 + 돌진/집기 버튼). 조리대에 닿으면 자동으로 쌓여요",
    controls: "joystick+2",
    actionLabel2: "집기",
    minPlayers: 2,
    valueUnit: "층",
    moveSpeed: 5,
    actionFx: { a: "dash" },
    actionLabel: "돌진",
  },
  {
    id: "snow",
    name: "눈싸움",
    mode: "ffa",
    description: "맵에 생기는 큰 눈덩이를 주워 원기옥처럼 던지세요! 맞으면 1.5초 얼음(그동안 무적), 3번 맞으면 아웃. 맞히면 1점, 막타는 3점.",
    howTo: "방향키/WASD 이동(조준), 스페이스 던지기 (폰: 끌기 + 던지기 버튼)",
    controls: "joystick+button",
    minPlayers: 2,
    valueUnit: "점",
    moveSpeed: 5,
    actionFx: {},
    actionLabel: "던지기",
  },
  {
    id: "crown",
    name: "왕관 쟁탈전",
    mode: "ffa",
    description: "왕관을 쓰고 있는 시간이 점수! 돌진으로 들이받으면 왕관이 튕겨 나가요. 왕관을 쓰면 조금 느려지지만, 정면 방어로 되받아칠 수 있습니다. 먼저 20초를 채우면 승리.",
    howTo: "방향키/WASD 이동, J(또는 스페이스) 돌진, K(또는 Shift) 방어 (폰: 끌기 + 돌진/방어 버튼)",
    controls: "joystick+2",
    minPlayers: 2,
    valueUnit: "초",
    moveSpeed: 5,
    actionFx: { a: "dash", b: "block" },
  },
  {
    id: "sumo",
    name: "밀어내기 아레나",
    mode: "ffa",
    description: "돌진으로 상대를 밀어 떨어뜨리세요! 방어하면 돌진을 막고 오히려 튕겨 냅니다. 바닥은 시간이 갈수록 가장자리부터 무너져요. 마지막까지 남으면 승리.",
    howTo: "방향키/WASD 이동, J(또는 스페이스) 돌진, K(또는 Shift) 방어 (폰: 끌기 + 돌진/방어 버튼)",
    controls: "joystick+2",
    minPlayers: 1,
    valueUnit: "",
    moveSpeed: 5,
    actionFx: { a: "dash", b: "block" },
  },
];

/** 경기장(원형) 반지름과 캐릭터 반지름. 서버 판정과 클라 그리기가 같이 씀 */
export const ARENA_RADIUS = 6;
export const PLAYER_RADIUS = 0.5;

export function getMinigameInfo(id: string): MinigameInfo | undefined {
  return MINIGAMES.find((m) => m.id === id);
}

/** 상태의 phase 값 */
export type Phase = "lobby" | "intro" | "practice" | "countdown" | "playing" | "roundResult" | "final";

/** 클라이언트 → 서버 메시지 */
export interface ClientMessages {
  setProfile: { nickname?: string; color?: number };
  ready: { ready: boolean };
  /** 연습 라운지에서 준비완료 */
  practiceReady: { ready: boolean };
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
  /** 버튼. kind "a" = 첫째 버튼(점프/돌진), "b" = 둘째 버튼(방어) */
  action: { kind?: "a" | "b" };
  /** 가짜 찾기: 투표 (target = 플레이어 id) */
  vote: { target: string };
  /** 재접속 등으로 비밀 지시를 다시 받고 싶을 때 */
  askSecret: Record<string, never>;
  addBot: Record<string, never>;
  removeBot: { id: string };
  /** 방장이 다른 사람을 내보내기 */
  kick: { id: string };
  backToLobby: Record<string, never>;
  /** 방장: 게임 도중에 그만두고 모두 대기실로 */
  abortGame: Record<string, never>;
  ping: { t: number };
}

/** 서버 → 클라이언트 메시지 */
export interface ServerMessages {
  pong: { t: number; server: number };
  error: { message: string };
  /** 가짜 찾기: 나에게만 보이는 지시 */
  secret: { role: "normal" | "fake"; color?: number };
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

export * from "./dodge.ts";
export * from "./crumble.ts";
export * from "./fake.ts";
export * from "./sumo.ts";
export * from "./memory.ts";
export * from "./sandwich.ts";

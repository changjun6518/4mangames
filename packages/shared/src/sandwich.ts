// 샌드위치 만들기 (2대2) - 서버와 클라가 같이 쓰는 값.

export interface Box {
  x: number;
  z: number;
  /** 가로/세로 반 길이 */
  hx: number;
  hz: number;
}

export const SANDWICH = {
  durationMs: 90000,
  /** 주방 바닥 (직사각형) 가로/세로 반 길이 */
  halfW: 7,
  halfD: 4.4,
  /** 테이블 높이 (재료가 올라가는 높이) */
  tableH: 0.9,
  /** 재료 집기/놓기 거리 */
  reach: 1.35,
  /** 재료 총 개수 (테이블 + 바닥 + 손) */
  totalItems: 11,
};

/** 가운데 테이블 6개 (3열 2줄). 못 지나가고, 사이사이가 길목 */
export const KITCHEN_TABLES: Box[] = [-3.2, 0, 3.2].flatMap((x) => [-1.9, 1.9].map((z) => ({ x, z, hx: 0.95, hz: 0.55 })));

/** 팀 조리대: 팀 0 왼쪽 벽, 팀 1 오른쪽 벽 */
export const KITCHEN_STATIONS: [Box, Box] = [
  { x: -6.35, z: 0, hx: 0.65, hz: 1.1 },
  { x: 6.35, z: 0, hx: 0.65, hz: 1.1 },
];

/** 테이블 위 재료 자리 (테이블마다 3칸) */
export const TABLE_SLOTS = [-0.55, 0, 0.55];

/** 점과 상자 사이 거리 (안이면 0) */
export function boxDist(b: Box, x: number, z: number) {
  const dx = Math.max(0, Math.abs(x - b.x) - b.hx);
  const dz = Math.max(0, Math.abs(z - b.z) - b.hz);
  return Math.hypot(dx, dz);
}

export const INGREDIENTS = [
  { id: "bread", name: "빵", emoji: "🍞", hex: "#e8b86d" },
  { id: "lettuce", name: "상추", emoji: "🥬", hex: "#6cc24a" },
  { id: "tomato", name: "토마토", emoji: "🍅", hex: "#e8402e" },
  { id: "cheese", name: "치즈", emoji: "🧀", hex: "#ffd23c" },
  { id: "ham", name: "햄", emoji: "🍖", hex: "#ff9eb0" },
  { id: "egg", name: "계란", emoji: "🍳", hex: "#fff6e0" },
  { id: "bacon", name: "베이컨", emoji: "🥓", hex: "#c0504d" },
  { id: "cucumber", name: "오이", emoji: "🥒", hex: "#3aa35a" },
] as const;

export type IngredientId = (typeof INGREDIENTS)[number]["id"];

export function ingredient(id: string) {
  return INGREDIENTS.find((i) => i.id === id) ?? INGREDIENTS[0];
}

/** state.gameData에 들어가는 내용 */
export interface SandwichData {
  /** 팀별 레시피 (아래에서 위 순서) */
  recipes: [string[], string[]];
  /** 팀별 지금까지 쌓은 층 수 */
  stacks: [number, number];
  /** 누가 무엇을 들고 있는지 (플레이어 id → 재료 id) */
  carry: Record<string, string>;
  /** 끝났을 때 이긴 팀 */
  winner?: 0 | 1 | "draw";
}

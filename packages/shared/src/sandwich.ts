// 샌드위치 만들기 (2대2) - 서버와 클라가 같이 쓰는 값.

export const SANDWICH = {
  durationMs: 90000,
  /** 팀 테이블 위치 (팀 0 왼쪽, 팀 1 오른쪽) */
  tableX: 4.3,
  tableR: 0.75,
  /** 테이블에서 이만큼 가까우면 들고 있는 재료를 자동으로 내려놓음 */
  deliverR: 1.45,
  /** 바닥에 깔려 있는 재료 수 */
  floorItems: 9,
};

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

// 기억력 O/X - 서버와 클라가 같이 쓰는 값과 그림 만들기.
// 그림은 시드 하나로 똑같이 만들어짐 (서버는 문제를 내고, 클라는 그림을 그림).
// 테마 = 배경 하나 + 물건 묶음 목록. 판마다 테마, 개수, 색, 위치, 시간대가 바뀜.

export const MEMORY = {
  /** 그림 보여 주는 시간, 문제당 고민 시간, 정답 공개 시간 (ms) */
  showMs: 10000,
  askMs: 6500,
  answerMs: 2800,
  questions: 4,
  /** 가운데 줄 근처(|x| < 이 값)는 대답 안 한 것으로 침 */
  midHalf: 0.45,
};

export const MEMORY_COLORS = [
  { k: "빨간", hex: "#ff3b4e" },
  { k: "파란", hex: "#2f7bff" },
  { k: "노란", hex: "#ffd23c" },
  { k: "초록", hex: "#22b45a" },
  { k: "보라", hex: "#9b5cff" },
  { k: "분홍", hex: "#ff7ac8" },
  { k: "주황", hex: "#ff8a1f" },
  { k: "하얀", hex: "#f8f8f8" },
  { k: "검은", hex: "#26262e" },
] as const;

export type TimeOfDay = "day" | "sunset" | "night";
export const TIME_TEXT: Record<TimeOfDay, string> = { day: "낮", sunset: "노을 지는 저녁", night: "밤" };

/** 그림 좌표계: 가로 400, 세로 300. 영역 = [x0, y0, x1, y1] */
type Area = [number, number, number, number];

export const MEMORY_BGS: Record<string, Record<string, Area>> = {
  town: { sky: [15, 18, 385, 105], back: [20, 150, 380, 175], ground: [15, 205, 385, 288] },
  beach: { sky: [15, 18, 385, 90], sea: [15, 120, 385, 160], sand: [15, 195, 385, 288] },
  underwater: { water: [20, 25, 380, 220], floor: [20, 250, 380, 288] },
  space: { sky: [15, 15, 385, 285] },
  snow: { sky: [15, 18, 385, 100], back: [20, 145, 380, 170], ground: [15, 200, 385, 288] },
  farm: { sky: [15, 18, 385, 100], back: [20, 150, 380, 175], ground: [15, 205, 385, 288] },
  forest: { sky: [15, 18, 385, 80], back: [20, 140, 380, 170], ground: [15, 200, 385, 288] },
  room: { wall: [20, 25, 380, 135], table: [20, 190, 380, 280] },
  desert: { sky: [15, 18, 385, 105], back: [20, 150, 380, 175], ground: [15, 205, 385, 288] },
  pond: { sky: [15, 18, 385, 90], bank: [15, 125, 385, 165], water: [70, 205, 330, 272] },
  city: { sky: [15, 15, 385, 85], street: [15, 225, 385, 288] },
  spooky: { sky: [15, 15, 385, 105], ground: [15, 200, 385, 288] },
  park: { sky: [15, 18, 385, 105], back: [20, 150, 380, 175], ground: [15, 205, 385, 288] },
};

/** 물건 종류 (클라 그림 이름과 같음) */
export type Kind =
  | "bird" | "balloon" | "kite" | "cloud" | "star" | "apple" | "cat" | "dog" | "car" | "house" | "tree" | "pine"
  | "flower" | "fish" | "crab" | "shell" | "starfish" | "boat" | "parasol" | "jelly" | "octopus" | "rocket" | "planet"
  | "ufo" | "snowman" | "gift" | "mushroom" | "butterfly" | "rabbit" | "chicken" | "pig" | "book" | "cupcake"
  | "icecream" | "donut" | "cup" | "ghost" | "pumpkin" | "bat" | "candle" | "cactus" | "clock" | "sign" | "frog"
  | "duck" | "lantern" | "bus" | "umbrella" | "bee" | "pencil" | "tent" | "moon";

/**
 * 물건 묶음.
 * color: same = 모두 같은 색, mixed = 제각각, mostly = 대부분 같고 한두 개만 다름, none = 색 문제 없음(고정색)
 * num: clock = 시계 시각, num = 숫자 써진 물건
 */
interface Group {
  k: Kind;
  name: string;
  unit: string;
  area: string;
  min: number;
  max: number;
  color: "same" | "mixed" | "mostly" | "none";
  s?: number;
  num?: "clock" | "num";
}

interface Theme {
  id: string;
  name: string;
  bg: string;
  times: TimeOfDay[];
  groups: Group[];
}

const G = (k: Kind, name: string, unit: string, area: string, min: number, max: number, color: Group["color"], extra: Partial<Group> = {}): Group => ({
  k, name, unit, area, min, max, color, ...extra,
});
const DAY: TimeOfDay[] = ["day", "day", "sunset", "night"];

export const MEMORY_THEMES: Theme[] = [
  { id: "town", name: "마을", bg: "town", times: DAY, groups: [
    G("house", "집", "채", "back", 2, 4, "mixed", { s: 1.5 }), G("bird", "새", "마리", "sky", 2, 7, "mostly"),
    G("car", "자동차", "대", "ground", 1, 3, "mixed", { s: 1.3 }), G("cat", "고양이", "마리", "ground", 0, 3, "mixed"),
    G("clock", "시계탑 시계", "개", "back", 1, 1, "none", { num: "clock", s: 1.4 }), G("flower", "꽃", "송이", "ground", 2, 7, "mixed"),
  ] },
  { id: "beach", name: "바닷가", bg: "beach", times: DAY, groups: [
    G("crab", "게", "마리", "sand", 1, 5, "none"), G("shell", "조개", "개", "sand", 2, 6, "mostly"), G("parasol", "파라솔", "개", "sand", 1, 3, "mixed", { s: 1.5 }),
    G("boat", "배", "척", "sea", 1, 3, "mixed", { s: 1.3 }), G("bird", "갈매기", "마리", "sky", 1, 5, "same"), G("starfish", "불가사리", "개", "sand", 0, 4, "same"),
  ] },
  { id: "sea", name: "바닷속", bg: "underwater", times: ["day"], groups: [
    G("fish", "물고기", "마리", "water", 3, 9, "mostly"), G("jelly", "해파리", "마리", "water", 1, 4, "same"), G("octopus", "문어", "마리", "floor", 0, 2, "same", { s: 1.2 }),
    G("starfish", "불가사리", "개", "floor", 1, 4, "mixed"), G("shell", "조개", "개", "floor", 0, 4, "same"), G("crab", "게", "마리", "floor", 0, 3, "none"),
  ] },
  { id: "space", name: "우주", bg: "space", times: ["night"], groups: [
    G("planet", "행성", "개", "sky", 2, 4, "mixed", { s: 1.6 }), G("rocket", "로켓", "대", "sky", 1, 3, "mixed", { s: 1.4 }), G("ufo", "UFO", "대", "sky", 0, 3, "same", { s: 1.3 }),
    G("star", "별", "개", "sky", 3, 8, "mostly"), G("moon", "달", "개", "sky", 0, 2, "none", { s: 1.4 }),
  ] },
  { id: "winter", name: "겨울 마을", bg: "snow", times: DAY, groups: [
    G("snowman", "눈사람", "개", "ground", 1, 4, "none", { s: 1.3 }), G("pine", "전나무", "그루", "back", 2, 5, "none", { s: 1.5 }), G("gift", "선물 상자", "개", "ground", 1, 5, "mixed"),
    G("house", "집", "채", "back", 1, 2, "mixed", { s: 1.5 }), G("bird", "새", "마리", "sky", 0, 4, "same"),
  ] },
  { id: "farm", name: "농장", bg: "farm", times: DAY, groups: [
    G("chicken", "닭", "마리", "ground", 1, 6, "none"), G("pig", "돼지", "마리", "ground", 1, 4, "none"), G("tree", "사과나무", "그루", "back", 1, 3, "none", { s: 1.6 }),
    G("house", "창고", "채", "back", 1, 1, "same", { s: 1.6 }), G("sign", "팻말 숫자", "개", "ground", 1, 1, "none", { num: "num" }), G("cloud", "구름", "개", "sky", 1, 4, "none", { s: 1.4 }),
  ] },
  { id: "forest", name: "숲속", bg: "forest", times: DAY, groups: [
    G("mushroom", "버섯", "개", "ground", 2, 7, "mostly"), G("rabbit", "토끼", "마리", "ground", 1, 4, "none"), G("butterfly", "나비", "마리", "sky", 1, 5, "mixed"),
    G("pine", "나무", "그루", "back", 3, 5, "none", { s: 1.6 }), G("bird", "새", "마리", "sky", 0, 4, "same"), G("flower", "꽃", "송이", "ground", 0, 5, "same"),
  ] },
  { id: "class", name: "교실", bg: "room", times: ["day"], groups: [
    G("book", "책", "권", "table", 2, 6, "mixed"), G("apple", "사과", "개", "table", 1, 4, "same"), G("clock", "벽시계", "개", "wall", 1, 1, "none", { num: "clock", s: 1.4 }),
    G("pencil", "연필", "자루", "table", 1, 5, "mixed"), G("sign", "칠판 숫자", "개", "wall", 1, 1, "none", { num: "num", s: 1.3 }), G("cup", "컵", "개", "table", 0, 3, "same"),
  ] },
  { id: "cafe", name: "카페", bg: "room", times: ["day"], groups: [
    G("cupcake", "컵케이크", "개", "table", 1, 5, "mixed"), G("donut", "도넛", "개", "table", 1, 5, "mostly"), G("cup", "커피잔", "개", "table", 1, 4, "same"),
    G("icecream", "아이스크림", "개", "table", 0, 3, "mixed"), G("clock", "벽시계", "개", "wall", 1, 1, "none", { num: "clock", s: 1.4 }), G("lantern", "전등", "개", "wall", 1, 3, "same"),
  ] },
  { id: "park", name: "공원", bg: "park", times: DAY, groups: [
    G("dog", "강아지", "마리", "ground", 1, 4, "none"), G("balloon", "풍선", "개", "sky", 1, 6, "mixed"), G("kite", "연", "개", "sky", 0, 2, "mixed", { s: 1.2 }),
    G("tree", "나무", "그루", "back", 2, 4, "none", { s: 1.6 }), G("umbrella", "우산", "개", "ground", 0, 3, "mixed", { s: 1.2 }), G("butterfly", "나비", "마리", "ground", 0, 4, "same"),
  ] },
  { id: "desert", name: "사막", bg: "desert", times: DAY, groups: [
    G("cactus", "선인장", "개", "ground", 2, 6, "none", { s: 1.3 }), G("sign", "이정표 숫자", "개", "ground", 1, 1, "none", { num: "num" }), G("bird", "독수리", "마리", "sky", 1, 4, "same"),
    G("cloud", "구름", "개", "sky", 0, 3, "none", { s: 1.4 }), G("tent", "텐트", "개", "back", 0, 2, "mixed", { s: 1.5 }), G("car", "지프차", "대", "ground", 0, 2, "same", { s: 1.3 }),
  ] },
  { id: "halloween", name: "할로윈 밤", bg: "spooky", times: ["night", "sunset"], groups: [
    G("pumpkin", "호박", "개", "ground", 2, 6, "none"), G("ghost", "유령", "마리", "sky", 1, 5, "none"), G("bat", "박쥐", "마리", "sky", 1, 6, "none"),
    G("candle", "촛불", "개", "ground", 0, 5, "mixed"), G("cat", "고양이", "마리", "ground", 0, 2, "same"), G("moon", "달", "개", "sky", 1, 1, "none", { s: 1.6 }),
  ] },
  { id: "pond", name: "연못", bg: "pond", times: DAY, groups: [
    G("frog", "개구리", "마리", "water", 1, 5, "none"), G("duck", "오리", "마리", "water", 1, 4, "mostly"), G("fish", "물고기", "마리", "water", 0, 5, "same"),
    G("flower", "꽃", "송이", "bank", 2, 6, "mixed"), G("butterfly", "나비", "마리", "sky", 0, 4, "mixed"), G("tree", "나무", "그루", "bank", 1, 3, "none", { s: 1.6 }),
  ] },
  { id: "city", name: "도시", bg: "city", times: DAY, groups: [
    G("car", "자동차", "대", "street", 2, 5, "mixed", { s: 1.3 }), G("bus", "버스", "대", "street", 0, 2, "same", { s: 1.5 }), G("bird", "새", "마리", "sky", 0, 5, "mostly"),
    G("sign", "정류장 번호", "개", "street", 1, 1, "none", { num: "num" }), G("umbrella", "우산", "개", "street", 0, 3, "mixed", { s: 1.2 }), G("balloon", "풍선", "개", "sky", 0, 3, "mixed"),
  ] },
  { id: "party", name: "생일 파티", bg: "room", times: ["day"], groups: [
    G("cupcake", "케이크", "개", "table", 1, 4, "mixed"), G("balloon", "풍선", "개", "wall", 2, 7, "mixed"), G("gift", "선물 상자", "개", "table", 1, 5, "mixed"),
    G("candle", "초", "개", "table", 0, 6, "same"), G("cat", "고양이", "마리", "table", 0, 2, "mixed"), G("sign", "벽에 붙은 숫자", "개", "wall", 1, 1, "none", { num: "num", s: 1.3 }),
  ] },
  { id: "garden", name: "봄 꽃밭", bg: "park", times: ["day", "day", "sunset"], groups: [
    G("flower", "꽃", "송이", "ground", 4, 10, "mixed"), G("butterfly", "나비", "마리", "sky", 1, 5, "mixed"), G("bee", "벌", "마리", "sky", 0, 5, "none"),
    G("rabbit", "토끼", "마리", "ground", 0, 3, "none"), G("cloud", "구름", "개", "sky", 1, 4, "none", { s: 1.4 }), G("tree", "나무", "그루", "back", 1, 3, "none", { s: 1.6 }),
  ] },
  { id: "camp", name: "캠핑장", bg: "forest", times: ["night", "sunset", "day"], groups: [
    G("tent", "텐트", "개", "ground", 1, 3, "mixed", { s: 1.6 }), G("lantern", "랜턴", "개", "ground", 1, 4, "same"), G("pine", "나무", "그루", "back", 2, 5, "none", { s: 1.6 }),
    G("star", "별", "개", "sky", 0, 6, "same"), G("mushroom", "버섯", "개", "ground", 0, 4, "same"), G("rabbit", "토끼", "마리", "ground", 0, 2, "none"),
  ] },
  { id: "harbor", name: "항구", bg: "beach", times: DAY, groups: [
    G("boat", "배", "척", "sea", 2, 5, "mixed", { s: 1.3 }), G("bird", "갈매기", "마리", "sky", 1, 6, "same"), G("fish", "물고기", "마리", "sand", 0, 4, "same"),
    G("house", "창고", "채", "sand", 1, 2, "mixed", { s: 1.5 }), G("sign", "부두 번호", "개", "sand", 1, 1, "none", { num: "num" }), G("cloud", "구름", "개", "sky", 0, 3, "none", { s: 1.4 }),
  ] },
  { id: "christmas", name: "크리스마스 밤", bg: "snow", times: ["night", "night", "sunset"], groups: [
    G("pine", "트리", "그루", "back", 1, 3, "none", { s: 1.6 }), G("gift", "선물 상자", "개", "ground", 2, 7, "mixed"), G("snowman", "눈사람", "개", "ground", 0, 3, "none", { s: 1.3 }),
    G("star", "별", "개", "sky", 2, 7, "same"), G("lantern", "가로등", "개", "ground", 0, 2, "same", { s: 1.3 }), G("house", "집", "채", "back", 1, 2, "mixed", { s: 1.5 }),
  ] },
  { id: "icecream", name: "아이스크림 가게", bg: "room", times: ["day"], groups: [
    G("icecream", "아이스크림", "개", "table", 2, 6, "mixed"), G("donut", "도넛", "개", "table", 0, 4, "same"), G("cup", "컵", "개", "table", 0, 3, "mixed"),
    G("clock", "벽시계", "개", "wall", 1, 1, "none", { num: "clock", s: 1.4 }), G("balloon", "풍선", "개", "wall", 0, 4, "mixed"), G("sign", "가격표 숫자", "개", "wall", 1, 1, "none", { num: "num", s: 1.2 }),
  ] },
  { id: "alien", name: "외계인 기지", bg: "desert", times: ["night", "sunset"], groups: [
    G("ufo", "UFO", "대", "sky", 1, 4, "mixed", { s: 1.3 }), G("cactus", "선인장", "개", "ground", 1, 4, "none", { s: 1.3 }), G("rocket", "로켓", "대", "ground", 0, 2, "same", { s: 1.4 }),
    G("star", "별", "개", "sky", 2, 7, "same"), G("moon", "달", "개", "sky", 1, 2, "none", { s: 1.4 }), G("tent", "텐트", "개", "back", 0, 2, "same", { s: 1.5 }),
  ] },
  { id: "rainy", name: "비 오는 거리", bg: "city", times: ["day", "sunset"], groups: [
    G("umbrella", "우산", "개", "street", 2, 6, "mixed", { s: 1.2 }), G("car", "자동차", "대", "street", 1, 3, "mixed", { s: 1.3 }), G("cloud", "먹구름", "개", "sky", 2, 5, "none", { s: 1.4 }),
    G("frog", "개구리", "마리", "street", 0, 3, "none"), G("dog", "강아지", "마리", "street", 0, 2, "none"), G("sign", "건물 번호", "개", "street", 1, 1, "none", { num: "num" }),
  ] },
  { id: "orchard", name: "과수원", bg: "farm", times: DAY, groups: [
    G("tree", "사과나무", "그루", "back", 2, 4, "none", { s: 1.6 }), G("apple", "땅에 떨어진 사과", "개", "ground", 2, 8, "mostly"), G("bird", "새", "마리", "sky", 0, 5, "same"),
    G("rabbit", "토끼", "마리", "ground", 0, 3, "none"), G("bee", "벌", "마리", "sky", 0, 4, "none"), G("cloud", "구름", "개", "sky", 1, 3, "none", { s: 1.4 }),
  ] },
  { id: "festival", name: "밤 축제", bg: "city", times: ["night", "sunset"], groups: [
    G("lantern", "등불", "개", "sky", 3, 8, "mixed"), G("balloon", "풍선", "개", "sky", 0, 4, "mixed"), G("icecream", "아이스크림", "개", "street", 0, 3, "mixed"),
    G("cat", "고양이", "마리", "street", 0, 2, "mixed"), G("star", "별", "개", "sky", 0, 5, "same"), G("sign", "가게 번호", "개", "street", 1, 1, "none", { num: "num" }),
  ] },
];

export interface MemoryObj {
  k: Kind;
  x: number;
  y: number;
  s: number;
  c: number;
  flip: boolean;
  n: number;
}

export interface MemoryScene {
  theme: string;
  themeName: string;
  bg: string;
  time: TimeOfDay;
  objs: MemoryObj[];
}

export interface MemoryQuestion {
  text: string;
  answer: boolean;
}

/** 단계별로 state.gameData에 들어가는 내용 */
export interface MemoryData {
  stage: "show" | "ask" | "answer" | "done";
  /** show 단계에만 들어감 (지나면 다시 못 봄) */
  seed?: number;
  q: number;
  total: number;
  text?: string;
  /** answer 단계에만 */
  answer?: boolean;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T>(r: () => number, arr: readonly T[]) => arr[Math.floor(r() * arr.length)];

function shuffle<T>(r: () => number, arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const COLORABLE = [0, 1, 2, 3, 4, 5, 6];

export function makeMemoryScene(seed: number): MemoryScene {
  const r = rng(seed);
  const theme = MEMORY_THEMES[int(r, 0, MEMORY_THEMES.length - 1)];
  const areas = MEMORY_BGS[theme.bg];
  const time = pick(r, theme.times);
  const objs: MemoryObj[] = [];
  const placed: { x: number; y: number; rad: number }[] = [];
  for (const g of theme.groups) {
    const n = int(r, g.min, g.max);
    const base = pick(r, COLORABLE);
    const odd = (base + int(r, 1, COLORABLE.length - 1)) % COLORABLE.length;
    const mixed = shuffle(r, COLORABLE);
    const a = areas[g.area];
    let oddCount = 0;
    for (let i = 0; i < n; i++) {
      let c = 0;
      if (g.color === "same") c = base;
      else if (g.color === "mixed") c = mixed[i % mixed.length];
      else if (g.color === "mostly") {
        // 대부분 같은 색, 한두 개만 다른 색 (3개 이상일 때만)
        c = n >= 3 && oddCount < (n >= 6 ? 2 : 1) && r() < 0.35 ? odd : base;
        if (c === odd) oddCount++;
      }
      // 폰에서도 잘 보이게 전체적으로 크게
      const s = (g.s ?? 1) * 1.35 * (0.85 + r() * 0.3);
      const rad = 12 * s;
      // 겹치지 않는 자리 찾기
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 50; tries++) {
        x = a[0] + rad * 0.6 + r() * Math.max(1, a[2] - a[0] - rad * 1.2);
        y = a[1] + r() * Math.max(1, a[3] - a[1] - rad * 0.6);
        if (placed.every((p) => Math.hypot(p.x - x, p.y - y) > (p.rad + rad) * 0.85)) break;
      }
      placed.push({ x, y, rad });
      const num = g.num === "clock" ? int(r, 1, 12) : g.num === "num" ? int(r, 2, 99) : 0;
      objs.push({ k: g.k, x: Math.round(x), y: Math.round(y), s: Math.round(s * 100) / 100, c, flip: r() < 0.5, n: num });
    }
  }
  // 뒤(위쪽)에 있는 것부터 그림
  objs.sort((p, q) => p.y - q.y);
  return { theme: theme.id, themeName: theme.name, bg: theme.bg, time, objs };
}

/** 받침이 있으면 true (조사 고르기) */
function batchim(w: string) {
  const c = w.charCodeAt(w.length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 !== 0;
  // 숫자/영문: 0 1 3 6 7 8 (영, 일, 삼, 육, 칠, 팔)은 받침 있음
  if (/[013678]$/.test(w)) return true;
  if (/[2459]$/.test(w)) return false;
  return /[LMNR]$/i.test(w);
}
const topic = (w: string) => w + (batchim(w) ? "은" : "는");
const subj = (w: string) => w + (batchim(w) ? "이" : "가");
const was = (w: string) => w + (batchim(w) ? "이었다" : "였다");
const colorWord = (c: number) => `${MEMORY_COLORS[c].k}색`;

export function makeMemoryQuestions(seed: number, count = MEMORY.questions): MemoryQuestion[] {
  const s = makeMemoryScene(seed);
  const theme = MEMORY_THEMES.find((t) => t.id === s.theme)!;
  const r = rng(seed ^ 0x9e3779b9);
  /** [묶음, 문제 만들기] - 같은 묶음에서는 한 문제만 */
  const gens: [string, () => MemoryQuestion][] = [];

  const numQ = (real: number, make: (n: number) => string, min = 0): MemoryQuestion => {
    if (r() < 0.5) return { text: make(real), answer: true };
    let n = real + (r() < 0.5 ? -1 : 1) * int(r, 1, 2);
    if (n < min) n = real + int(r, 1, 2);
    return { text: make(n), answer: false };
  };
  const otherColor = (not: number[]) => pick(r, COLORABLE.filter((c) => !not.includes(c)));

  for (const g of theme.groups) {
    const items = s.objs.filter((o) => o.k === g.k);
    const n = items.length;
    const name = g.name;
    if (g.num === "clock") {
      const h = items[0]?.n ?? 12;
      gens.push([g.k, () => numQ(h, (x) => `${topic(name)} ${((x + 11) % 12) + 1}시를 가리켰다`)]);
      continue;
    }
    if (g.num === "num") {
      const v = items[0]?.n ?? 0;
      gens.push([g.k, () => numQ(v, (x) => `${topic(name)} ${was(String(x))}`, 1)]);
      continue;
    }
    // 개수
    if (g.max > 1) gens.push([g.k, () => numQ(n, (x) => (x === 0 ? `${subj(name)} 하나도 없었다` : `${topic(name)} ${x}${was(g.unit)}`))]);
    // 있었다 (0개가 될 수 있는 묶음)
    if (g.min === 0) gens.push([g.k, () => ({ text: `${subj(name)} 있었다`, answer: n > 0 })]);
    if (n === 0 || g.color === "none") continue;
    const colors = items.map((o) => o.c);
    const set = [...new Set(colors)];
    if (g.color === "same" || n === 1) {
      gens.push([g.k, () => {
        const real = colors[0];
        const c = r() < 0.5 ? real : otherColor([real]);
        return { text: n === 1 ? `${topic(name)} ${was(colorWord(c))}` : `${topic(name)} 모두 ${was(colorWord(c))}`, answer: c === real };
      }]);
    } else if (g.color === "mixed") {
      gens.push([g.k, () => {
        // 모든 색이 다 있으면 없는 색이 없으니 있는 색으로
        const c = r() < 0.5 || set.length >= COLORABLE.length ? pick(r, set) : otherColor(set);
        return { text: `${colorWord(c)} ${subj(name)} 있었다`, answer: set.includes(c) };
      }]);
    } else {
      // mostly: 모두 같은 색이었나? 또는 대부분 무슨 색?
      gens.push([g.k, () => {
        const main = [...set].sort((a, b) => colors.filter((x) => x === b).length - colors.filter((x) => x === a).length)[0];
        if (r() < 0.5) return { text: `${topic(name)} 모두 같은 색이었다`, answer: set.length === 1 };
        const c = r() < 0.5 ? main : otherColor([main]);
        return { text: `${topic(name)} 대부분 ${was(colorWord(c))}`, answer: c === main };
      }]);
    }
  }
  // 시간대
  if (new Set(theme.times).size > 1) {
    gens.push(["time", () => {
      const t = r() < 0.5 ? s.time : pick(r, (["day", "sunset", "night"] as TimeOfDay[]).filter((x) => x !== s.time));
      return { text: `${TIME_TEXT[t]} 풍경이었다`, answer: t === s.time };
    }]);
  }
  // 이 그림엔 절대 없는 물건 (함정)
  const here = new Set(theme.groups.map((g) => g.k));
  const decoys = MEMORY_THEMES.flatMap((t) => t.groups).filter((g) => !here.has(g.k) && !g.num);
  if (decoys.length) gens.push(["decoy", () => ({ text: `${subj(pick(r, decoys).name)} 있었다`, answer: false })]);

  const out: MemoryQuestion[] = [];
  const used = new Set<string>();
  const texts = new Set<string>();
  for (const [key, gen] of shuffle(r, gens)) {
    if (out.length >= count) break;
    if (used.has(key)) continue;
    const q = gen();
    if (texts.has(q.text)) continue;
    texts.add(q.text);
    used.add(key);
    out.push(q);
  }
  return out;
}

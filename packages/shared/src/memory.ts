// 기억력 O/X - 서버와 클라가 같이 쓰는 값과 그림 만들기.
// 그림은 시드 하나로 똑같이 만들어짐 (서버는 문제를 내고, 클라는 그림을 그림).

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

export const APPLE_COLORS = [
  { k: "빨간", hex: "#e8273a" },
  { k: "초록", hex: "#7ccf2e" },
  { k: "황금", hex: "#f5c400" },
] as const;

export const CAT_COLORS = [
  { k: "검은", hex: "#26262e" },
  { k: "주황", hex: "#f39a3a" },
  { k: "하얀", hex: "#f4f1ea" },
  { k: "회색", hex: "#8d8f99" },
] as const;

export type TimeOfDay = "day" | "sunset" | "night";
export const TIME_TEXT: Record<TimeOfDay, string> = { day: "한낮", sunset: "노을 지는 저녁", night: "밤" };

export interface MemoryScene {
  time: TimeOfDay;
  stars: { x: number; y: number; r: number }[];
  clouds: { x: number; y: number; s: number }[];
  birds: { x: number; y: number; c: number; s: number }[];
  balloons: { x: number; y: number; c: number }[];
  kite: { x: number; y: number; c: number } | null;
  tower: { hour: number; flag: number };
  houses: { x: number; w: number; roof: number; wall: number; windows: boolean[]; door: number; num: number }[];
  tree: { apple: number; apples: { x: number; y: number }[] };
  pond: { fish: { x: number; y: number; flip: boolean }[] };
  cats: { x: number; y: number; c: number; flip: boolean }[];
  car: { x: number; c: number; flip: boolean };
  flowers: { x: number; y: number; c: number }[];
  dog: boolean;
  umbrella: number;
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

/** 그림 그리는 좌표계: 가로 400, 세로 300 */
export function makeMemoryScene(seed: number): MemoryScene {
  const r = rng(seed);
  const time = pick(r, ["day", "day", "sunset", "night"] as const);
  const stars = time === "night" ? Array.from({ length: int(r, 6, 14) }, () => ({ x: int(r, 5, 395), y: int(r, 5, 90), r: 0.8 + r() * 1.4 })) : [];
  const nCloud = int(r, 1, 5);
  const clouds = Array.from({ length: nCloud }, (_, i) => ({
    x: 30 + (i + r() * 0.6) * (340 / nCloud),
    y: int(r, 18, 70),
    s: 0.7 + r() * 0.6,
  }));
  // 새: 대부분 같은 색, 가끔 한두 마리만 다른 색 (헷갈리게)
  const birdMain = int(r, 0, MEMORY_COLORS.length - 1);
  const birdOdd = (birdMain + int(r, 1, MEMORY_COLORS.length - 1)) % MEMORY_COLORS.length;
  const nBird = int(r, 3, 9);
  const birds = Array.from({ length: nBird }, () => ({
    x: int(r, 20, 380),
    y: int(r, 20, 115),
    c: r() < 0.22 ? birdOdd : birdMain,
    s: 0.8 + r() * 0.5,
  }));
  const balloonColors = shuffle(r, [0, 1, 2, 3, 4, 5, 6]).slice(0, int(r, 2, 5));
  const balloons = balloonColors.map((c, i) => ({ x: 328 + i * 14 + int(r, -3, 3), y: 95 + int(r, -10, 12), c }));
  const kite = r() < 0.6 ? { x: int(r, 120, 260), y: int(r, 30, 70), c: int(r, 0, 6) } : null;
  const tower = { hour: int(r, 1, 12), flag: int(r, 0, 6) };
  const nHouse = int(r, 2, 3);
  const houses = Array.from({ length: nHouse }, (_, i) => {
    const w = nHouse === 2 ? 70 : 48;
    const nWin = nHouse === 2 ? 4 : 2;
    return {
      x: 8 + i * (w + 10),
      w,
      roof: int(r, 0, 6),
      wall: int(r, 0, 2),
      windows: Array.from({ length: nWin }, () => r() < 0.5),
      door: int(r, 0, 6),
      num: int(r, 2, 99),
    };
  });
  const nApple = int(r, 3, 9);
  const appleSpots = shuffle(
    r,
    Array.from({ length: 12 }, (_, i) => ({ x: 300 + Math.cos(i * 2.4) * (12 + (i % 3) * 9), y: 150 + Math.sin(i * 2.4) * (10 + (i % 3) * 6) })),
  );
  const tree = { apple: int(r, 0, APPLE_COLORS.length - 1), apples: appleSpots.slice(0, nApple) };
  const pond = {
    fish: Array.from({ length: int(r, 0, 5) }, (_, i) => ({ x: 40 + i * 18 + int(r, -3, 3), y: 262 + int(r, -6, 6), flip: r() < 0.5 })),
  };
  const nCat = int(r, 1, 4);
  const cats = Array.from({ length: nCat }, (_, i) => ({ x: 20 + i * 42 + int(r, 0, 14), y: 214, c: int(r, 0, CAT_COLORS.length - 1), flip: r() < 0.5 }));
  const car = { x: int(r, 150, 320), c: int(r, 0, 7), flip: r() < 0.5 };
  const flowers = Array.from({ length: int(r, 4, 10) }, (_, i) => ({ x: 170 + i * 22 + int(r, -5, 5), y: 272 + int(r, -6, 8), c: int(r, 0, 6) }));
  return { time, stars, clouds, birds, balloons, kite, tower, houses, tree, pond, cats, car, flowers, dog: r() < 0.5, umbrella: r() < 0.55 ? int(r, 0, 6) : -1 };
}

function shuffle<T>(r: () => number, arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 숫자 문제: 진짜거나, 1~2 차이 나는 가짜 */
function numQ(r: () => number, real: number, make: (n: number) => string, min = 0): MemoryQuestion {
  if (r() < 0.5) return { text: make(real), answer: true };
  let n = real + (r() < 0.5 ? -1 : 1) * int(r, 1, 2);
  if (n < min) n = real + int(r, 1, 2);
  return { text: make(n), answer: false };
}

/** 색 문제: 진짜 색이거나 다른 색 */
function colorQ(r: () => number, real: number, colors: readonly { k: string }[], make: (k: string) => string): MemoryQuestion {
  if (r() < 0.5) return { text: make(colors[real].k), answer: true };
  const other = (real + int(r, 1, colors.length - 1)) % colors.length;
  return { text: make(colors[other].k), answer: false };
}

export function makeMemoryQuestions(seed: number, count = MEMORY.questions): MemoryQuestion[] {
  const s = makeMemoryScene(seed);
  const r = rng(seed ^ 0x9e3779b9);
  const C = MEMORY_COLORS;
  const gens: (() => MemoryQuestion)[] = [
    () => numQ(r, s.birds.length, (n) => `하늘에 새는 ${n}마리였다`, 1),
    () => {
      const odd = s.birds.some((b) => b.c !== s.birds[0].c);
      const main = s.birds.filter((b) => b.c === s.birds[0].c).length >= s.birds.length / 2 ? s.birds[0].c : s.birds.find((b) => b.c !== s.birds[0].c)!.c;
      if (r() < 0.5) return { text: "새들은 모두 같은 색이었다", answer: !odd };
      return colorQ(r, main, C, (k) => `새들은 대부분 ${k}색이었다`);
    },
    () => colorQ(r, s.tree.apple, APPLE_COLORS, (k) => `나무의 사과는 ${k}색이었다`),
    () => numQ(r, s.tree.apples.length, (n) => `나무에 사과가 ${n}개 달려 있었다`, 1),
    () => {
      const has = new Set(s.balloons.map((b) => b.c));
      const c = r() < 0.5 ? pick(r, [...has]) : pick(r, [0, 1, 2, 3, 4, 5, 6].filter((x) => !has.has(x)));
      return { text: `${C[c].k}색 풍선이 있었다`, answer: has.has(c) };
    },
    () => numQ(r, s.balloons.length, (n) => `풍선은 ${n}개였다`, 1),
    () => numQ(r, s.tower.hour, (n) => `시계탑 시계는 ${((n + 11) % 12) + 1}시를 가리켰다`),
    () => colorQ(r, s.tower.flag, C, (k) => `시계탑 깃발은 ${k}색이었다`),
    () => numQ(r, s.cats.length, (n) => `고양이는 ${n}마리였다`, 1),
    () => {
      const has = new Set(s.cats.map((c) => c.c));
      const c = int(r, 0, CAT_COLORS.length - 1);
      return { text: `${CAT_COLORS[c].k} 고양이가 있었다`, answer: has.has(c) };
    },
    () => numQ(r, s.pond.fish.length, (n) => (n === 0 ? "연못에 물고기가 없었다" : `연못에 물고기가 ${n}마리 있었다`)),
    () => colorQ(r, s.car.c, C, (k) => `자동차는 ${k}색이었다`),
    () => {
      const times: TimeOfDay[] = ["day", "sunset", "night"];
      const t = r() < 0.5 ? s.time : pick(r, times.filter((x) => x !== s.time));
      return { text: `${TIME_TEXT[t]} 풍경이었다`, answer: t === s.time };
    },
    () => {
      const h = pick(r, s.houses);
      return numQ(r, h.num, (n) => `${C[h.roof].k} 지붕 집의 문패 번호는 ${n}번이었다`, 1);
    },
    () => numQ(r, s.houses.reduce((a, h) => a + h.windows.filter(Boolean).length, 0), (n) => `불 켜진 창문은 모두 ${n}개였다`),
    () => numQ(r, s.clouds.length, (n) => `구름은 ${n}개였다`, 1),
    () => (r() < 0.5 ? { text: "하늘에 연이 날고 있었다", answer: !!s.kite } : s.kite ? colorQ(r, s.kite.c, C, (k) => `연은 ${k}색이었다`) : { text: "하늘에 연이 날고 있었다", answer: false }),
    () => ({ text: "강아지가 있었다", answer: s.dog }),
    () => (s.umbrella >= 0 && r() < 0.6 ? colorQ(r, s.umbrella, C, (k) => `${k}색 우산이 있었다`) : { text: "우산을 든 사람이 있었다", answer: s.umbrella >= 0 }),
    () => numQ(r, s.flowers.length, (n) => `꽃은 ${n}송이였다`, 1),
    () => numQ(r, s.houses.length, (n) => `집은 ${n}채였다`, 1),
  ];
  const order = shuffle(r, gens.map((_, i) => i)).slice(0, count);
  return order.map((i) => gens[i]());
}

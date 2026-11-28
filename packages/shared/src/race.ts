// 추격 레이스 코스. 서버(판정)와 클라(그리기)가 같은 코스 데이터와 시간 함수를 씁니다.
// 움직이는 장애물과 추격 벽은 "시작 후 경과 시간"만으로 위치가 정해져서 매 틱 동기화할 필요가 없습니다.
// 좌표: 앞으로 달리는 방향 = -z, 코스 폭은 x ∈ [-W/2, W/2], 바닥 높이 y = 0.

export const RACE = {
  width: 9,
  moduleLength: 14,
  startLength: 8,
  finishLength: 10,
  modulesPerCourse: 5,
  /** 추격 벽: 시작 위치, 출발 지연(초), 처음/최종 속도(m/s), 가속 시간(초) */
  wall: { z0: 5, delay: 2.5, speed0: 2.6, speed1: 4.8, rampSec: 24 },
};

export interface FloorRect {
  x0: number;
  x1: number;
  /** zMax가 뒤(출발 쪽), zMin이 앞 */
  zMin: number;
  zMax: number;
  /** 구간 색 번호 */
  tone: number;
}

export type Obstacle =
  /** 고정 블록 (높아서 점프로 못 넘음) */
  | { type: "box"; x: number; z: number; w: number; d: number; h: number }
  /** 좌우로 미끄러지는 벽: x(t) = x + amp * sin(2πt/period + phase) */
  | { type: "slider"; x: number; z: number; w: number; d: number; h: number; amp: number; period: number; phase: number }
  /** 가운데 기둥을 축으로 도는 낮은 막대 (점프로 넘을 수 있음) */
  | { type: "sweeper"; x: number; z: number; len: number; h: number; period: number; phase: number; dir: 1 | -1 }
  /** 밟으면 높이 튀어 오르는 발판 */
  | { type: "pad"; x: number; z: number; w: number; d: number };

export interface Course {
  seed: number;
  width: number;
  floors: FloorRect[];
  obstacles: Obstacle[];
  /** 이 z보다 앞(작은 값)으로 가면 결승 */
  finishZ: number;
  /** 코스 끝 */
  endZ: number;
  /** 구간 이름들 (설명용) */
  modules: string[];
}

export const MODULE_NAMES: Record<string, string> = {
  stepping: "징검다리 구멍",
  pillars: "기둥 숲",
  sliders: "미닫이 벽",
  sweeper: "회전 막대",
  bridges: "외나무다리",
  launch: "점프대 협곡",
};

/** 시드 고정 난수 (서버와 클라가 같은 코스를 만듦) */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateCourse(seed: number): Course {
  const rnd = mulberry32(seed);
  const W = RACE.width;
  const hw = W / 2;
  const L = RACE.moduleLength;
  const floors: FloorRect[] = [];
  const obstacles: Obstacle[] = [];
  const full = (zMax: number, zMin: number, tone: number) => floors.push({ x0: -hw, x1: hw, zMin, zMax, tone });

  // 출발 구역 (벽 뒤까지 바닥이 있어야 시작 때 안 떨어짐)
  let z = 0;
  full(RACE.wall.z0 + 2, -RACE.startLength, 0);
  z = -RACE.startLength;

  // 구간 순서: 섞어서 5개, 첫 구간은 쉬운 것 중에서
  const pool = Object.keys(MODULE_NAMES);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const easy = ["pillars", "sliders", "stepping"];
  const firstIdx = pool.findIndex((m) => easy.includes(m));
  [pool[0], pool[firstIdx]] = [pool[firstIdx], pool[0]];
  const modules = pool.slice(0, RACE.modulesPerCourse);

  modules.forEach((name, mi) => {
    const zs = z;
    const ze = z - L;
    const tone = (mi % 3) + 1;
    switch (name) {
      case "stepping": {
        // 구멍 줄 두 개: 첫 줄은 다리 두 개가 놓여 있고, 둘째 줄은 통째로 비어 있어 점프해야 함
        full(zs, zs - 3, tone);
        const bridges = [-hw + 1 + rnd() * 2.5, hw - 1 - rnd() * 2.5];
        for (const bx of bridges) floors.push({ x0: bx - 0.9, x1: bx + 0.9, zMin: zs - 5, zMax: zs - 3, tone });
        full(zs - 5, zs - 8, tone);
        // 둘째 줄: 1.8m 구멍
        full(zs - 9.8, ze, tone);
        break;
      }
      case "pillars": {
        full(zs, ze, tone);
        for (let row = 0; row < 3; row++) {
          const rz = zs - 2.5 - row * 4;
          const offset = row % 2 === 0 ? 0 : 1.5;
          for (let c = 0; c < 3; c++) {
            const px = -3 + c * 3 + offset + (rnd() - 0.5) * 0.8;
            if (Math.abs(px) > hw - 0.6) continue;
            obstacles.push({ type: "box", x: px, z: rz + (rnd() - 0.5), w: 1.3, d: 1.3, h: 2.2 });
          }
        }
        break;
      }
      case "sliders": {
        full(zs, ze, tone);
        for (let k = 0; k < 3; k++) {
          obstacles.push({
            type: "slider",
            x: 0,
            z: zs - 3 - k * 4,
            w: 4.2,
            d: 1,
            h: 1.8,
            amp: 2.6,
            period: 2.4 + rnd() * 0.9,
            phase: k * 2.1 + rnd(),
          });
        }
        break;
      }
      case "sweeper": {
        full(zs, ze, tone);
        const cz = zs - L / 2;
        obstacles.push({ type: "box", x: 0, z: cz, w: 1, d: 1, h: 1.3 });
        obstacles.push({ type: "sweeper", x: 0, z: cz, len: 4.6, h: 0.55, period: 2.4 + rnd() * 0.6, phase: rnd() * 6, dir: rnd() < 0.5 ? 1 : -1 });
        break;
      }
      case "bridges": {
        // 양옆 좁은 다리 두 개, 한쪽은 중간이 끊겨 있음
        full(zs, zs - 2, tone);
        const broken = rnd() < 0.5 ? 0 : 1;
        [-2.7, 2.7].forEach((bx, k) => {
          if (k === broken) {
            floors.push({ x0: bx - 1, x1: bx + 1, zMin: zs - 6, zMax: zs - 2, tone });
            floors.push({ x0: bx - 1, x1: bx + 1, zMin: ze + 2, zMax: zs - 7.6, tone });
          } else {
            floors.push({ x0: bx - 1, x1: bx + 1, zMin: ze + 2, zMax: zs - 2, tone });
          }
        });
        // 가운데 작은 섬
        floors.push({ x0: -0.8, x1: 0.8, zMin: zs - 8, zMax: zs - 6, tone });
        full(ze + 2, ze, tone);
        break;
      }
      case "launch": {
        // 점프대 없이는 못 건너는 4.5m 협곡
        full(zs, zs - 5, tone);
        obstacles.push({ type: "pad", x: -2.5, z: zs - 4.3, w: 3, d: 1.4 });
        obstacles.push({ type: "pad", x: 2.5, z: zs - 4.3, w: 3, d: 1.4 });
        full(zs - 9.5, ze, tone);
        obstacles.push({ type: "box", x: 0, z: zs - 4.3, w: 2, d: 1.4, h: 1 });
        break;
      }
    }
    z = ze;
  });

  // 결승 구역
  full(z, z - RACE.finishLength, 0);
  const finishZ = z - 3;
  return { seed, width: W, floors, obstacles, finishZ, endZ: z - RACE.finishLength, modules };
}

/** 시작 후 t초의 추격 벽 위치 (z). 결승선 조금 뒤에서 멈춤 */
export function wallZ(course: Course, t: number): number {
  const w = RACE.wall;
  const tt = Math.max(0, t - w.delay);
  const r = Math.min(tt, w.rampSec);
  // 속도가 speed0 → speed1로 선형 증가
  const dist = w.speed0 * r + ((w.speed1 - w.speed0) * r * r) / (2 * w.rampSec) + w.speed1 * Math.max(0, tt - w.rampSec);
  return Math.max(course.finishZ + 1.5, w.z0 - dist);
}

export function sliderX(o: Extract<Obstacle, { type: "slider" }>, t: number) {
  return o.x + o.amp * Math.sin((2 * Math.PI * t) / o.period + o.phase);
}

export function sweeperAngle(o: Extract<Obstacle, { type: "sweeper" }>, t: number) {
  return o.phase + (o.dir * 2 * Math.PI * t) / o.period;
}

/** (x, z)가 바닥 위인지 (가장자리 여유 margin) */
export function onFloor(course: Course, x: number, z: number, margin = 0.15): boolean {
  for (const f of course.floors) {
    if (x >= f.x0 - margin && x <= f.x1 + margin && z >= f.zMin - margin && z <= f.zMax + margin) return true;
  }
  return false;
}

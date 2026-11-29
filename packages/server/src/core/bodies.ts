// 캐릭터끼리 부딪힐 때 공통 처리 (돌진 같은 특수 충돌 말고 그냥 몸이 닿았을 때).
// 길막이 되도록: 가만히 버티는 사람(조이스틱 안 누르고 거의 멈춤)은 무겁게 쳐서 잘 안 밀림.
import { PLAYER_RADIUS } from "@party/shared";

export interface Pushable {
  x: number;
  z: number;
  vx: number;
  vz: number;
  inX: number;
  inZ: number;
}

/** 버티는 사람의 무게 (움직이는 사람은 1) */
const PLANTED_MASS = 5;
/** 부딪힐 때 튕기는 정도 (작을수록 덜 튕김 = 막히는 느낌) */
const BOUNCE = 0.15;

function mass(p: Pushable) {
  const pushing = Math.hypot(p.inX, p.inZ) > 0.2;
  const slow = Math.hypot(p.vx, p.vz) < 1.5;
  return !pushing && slow ? PLANTED_MASS : 1;
}

/** 두 캐릭터가 겹쳤으면 떼어 놓음. 겹쳤으면 true */
export function pushApart(a: Pushable, b: Pushable, radius = PLAYER_RADIUS): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz) || 1e-4;
  const overlap = 2 * radius - dist;
  if (overlap <= 0) return false;
  const nx = dx / dist;
  const nz = dz / dist;
  const ma = mass(a);
  const mb = mass(b);
  const ka = mb / (ma + mb);
  const kb = ma / (ma + mb);
  a.x -= nx * overlap * ka;
  a.z -= nz * overlap * ka;
  b.x += nx * overlap * kb;
  b.z += nz * overlap * kb;
  // 서로 다가가는 속도만 없앰 (무거운 쪽은 거의 안 밀림)
  const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  if (rel < 0) {
    const j = (-(1 + BOUNCE) * rel) / (1 / ma + 1 / mb);
    a.vx -= (j / ma) * nx;
    a.vz -= (j / ma) * nz;
    b.vx += (j / mb) * nx;
    b.vz += (j / mb) * nz;
  }
  return true;
}

/** 겹침/튕김을 나눌 비율 [a 몫, b 몫]. 무거운 쪽이 적게 움직임. 둘이 같으면 [0.5, 0.5] */
export function splitByMass(a: Pushable, b: Pushable): [number, number] {
  const ma = mass(a);
  const mb = mass(b);
  return [mb / (ma + mb), ma / (ma + mb)];
}

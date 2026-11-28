// S1 캐릭터 이동: 바닥 평면 위 원통. 가속/감속, 캐릭터끼리 밀기, 경기장 벽.
// 물리 엔진 없이 원과 원의 충돌만 씁니다.
import { ARENA_RADIUS, PLAYER_RADIUS } from "@party/shared";

export const MOVE = {
  /** 최고 속도 (m/s) */
  maxSpeed: 5.5,
  /** 원하는 속도로 붙는 빠르기 (클수록 즉각적) */
  response: 12,
  /** 부딪혔을 때 튕기는 정도 */
  bounce: 0.4,
};

export interface Body {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** 조이스틱 입력 (길이 0~1) */
  inX: number;
  inZ: number;
  /** 이 시각(ms)까지 조작 불가 */
  stunnedUntil: number;
  radius: number;
  /** 바라보는 방향 */
  rot: number;
}

export function makeBody(id: string, x: number, z: number): Body {
  return { id, x, z, vx: 0, vz: 0, inX: 0, inZ: 0, stunnedUntil: 0, radius: PLAYER_RADIUS, rot: Math.atan2(-x, -z) };
}

/** 원 둘레에 n명을 같은 간격으로 세우기 (가운데를 바라봄) */
export function ringSpawn(ids: string[], radius: number): Body[] {
  return ids.map((id, i) => {
    const a = (i / Math.max(1, ids.length)) * Math.PI * 2 + Math.PI / 4;
    return makeBody(id, Math.sin(a) * radius, Math.cos(a) * radius);
  });
}

export function setInput(b: Body, x: number, z: number) {
  const len = Math.hypot(x, z);
  const k = len > 1 ? 1 / len : 1;
  b.inX = Number.isFinite(x) ? x * k : 0;
  b.inZ = Number.isFinite(z) ? z * k : 0;
}

export function stepBodies(bodies: Body[], dtMs: number, now: number, arenaRadius = ARENA_RADIUS) {
  const dt = dtMs / 1000;
  const t = Math.min(1, MOVE.response * dt);

  for (const b of bodies) {
    const stunned = now < b.stunnedUntil;
    const wantX = stunned ? 0 : b.inX * MOVE.maxSpeed;
    const wantZ = stunned ? 0 : b.inZ * MOVE.maxSpeed;
    b.vx += (wantX - b.vx) * t;
    b.vz += (wantZ - b.vz) * t;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    if (!stunned && Math.hypot(b.inX, b.inZ) > 0.2) b.rot = Math.atan2(b.inX, b.inZ);
  }

  // 캐릭터끼리 겹치면 반씩 밀어내고 살짝 튕김
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const c = bodies[j];
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const dist = Math.hypot(dx, dz) || 0.0001;
      const overlap = a.radius + c.radius - dist;
      if (overlap <= 0) continue;
      const nx = dx / dist;
      const nz = dz / dist;
      a.x -= nx * overlap * 0.5;
      a.z -= nz * overlap * 0.5;
      c.x += nx * overlap * 0.5;
      c.z += nz * overlap * 0.5;
      const rel = (c.vx - a.vx) * nx + (c.vz - a.vz) * nz;
      if (rel < 0) {
        const imp = (-(1 + MOVE.bounce) * rel) / 2;
        a.vx -= imp * nx;
        a.vz -= imp * nz;
        c.vx += imp * nx;
        c.vz += imp * nz;
      }
    }
  }

  // 경기장 벽
  for (const b of bodies) {
    const max = arenaRadius - b.radius;
    const d = Math.hypot(b.x, b.z);
    if (d > max) {
      b.x *= max / d;
      b.z *= max / d;
      const nx = b.x / max;
      const nz = b.z / max;
      const out = b.vx * nx + b.vz * nz;
      if (out > 0) {
        b.vx -= out * nx;
        b.vz -= out * nz;
      }
    }
  }
}

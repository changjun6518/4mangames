// 추격 레이스 (개인전). 뒤에서 롤러가 쫓아오는 장애물 코스를 달려 결승선까지.
// 롤러에 닿거나 코스 밖으로 떨어지면 탈락. 순위: 결승 순서 → (시간 끝까지 살아남은 사람은 앞선 순서) → 늦게 탈락한 순서.
import {
  PLAYER_RADIUS,
  generateCourse,
  onFloor,
  sliderX,
  sweeperAngle,
  wallZ,
  type Course,
  type Obstacle,
} from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

// ---- 튜닝 값
const DURATION_MS = 60000;
const RUN_SPEED = 6.6;
const GROUND_RESPONSE = 14;
const AIR_RESPONSE = 4;
const JUMP_V = 7.6;
const GRAVITY = 24;
const PAD_V = 12.5;
const PAD_FORWARD = 7;
const JUMP_BUFFER_MS = 160;
/** 바닥에서 벗어난 직후 잠깐은 점프 가능 (가장자리 판정 관대하게) */
const COYOTE_MS = 100;
const SWEEP_KNOCK = 10;
const SWEEP_STUN_MS = 550;
const OUT_Y = -7;
const R = PLAYER_RADIUS;

interface Runner {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  inX: number;
  inZ: number;
  rot: number;
  grounded: boolean;
  lastGroundAt: number;
  jumpUntil: number;
  stunnedUntil: number;
  hitCooldown: number;
  /** 바닥이 없는 곳에서 바닥 높이 아래로 내려감 = 되돌릴 수 없는 낙하 */
  falling: boolean;
  out: boolean;
  outAt: number;
  finished: boolean;
  finishOrder: number;
}

export class ObstacleRace extends Minigame {
  readonly id = "obstacle-race";
  readonly mode = "ffa" as const;
  readonly durationMs = DURATION_MS;

  private course!: Course;
  private runners: Runner[] = [];
  private t0 = 0;
  private finishCount = 0;
  private botLane: Record<string, number> = {};

  setup() {
    this.course = generateCourse(Math.floor(Math.random() * 1e9));
    this.ctx.state.gameData = JSON.stringify(this.course);
    const n = this.ctx.players.length;
    this.runners = this.ctx.players.map((id, i) => ({
      id,
      x: (i - (n - 1) / 2) * 1.8,
      y: 0,
      z: -2,
      vx: 0,
      vy: 0,
      vz: 0,
      inX: 0,
      inZ: 0,
      rot: Math.PI,
      grounded: true,
      lastGroundAt: 0,
      jumpUntil: 0,
      stunnedUntil: 0,
      hitCooldown: 0,
      falling: false,
      out: false,
      outAt: 0,
      finished: false,
      finishOrder: 0,
    }));
    this.sync();
  }

  start() {
    this.t0 = this.ctx.now();
    this.ctx.state.gameT0 = this.t0;
  }

  onInput(playerId: string, input: MinigameInput) {
    const r = this.runners.find((x) => x.id === playerId);
    if (!r || r.out) return;
    if (input.type === "move") {
      const len = Math.hypot(input.x, input.z);
      const k = len > 1 ? 1 / len : 1;
      r.inX = input.x * k;
      r.inZ = input.z * k;
    } else if ((input.type === "action" && input.kind === "a") || input.type === "tap") {
      r.jumpUntil = this.ctx.now() + JUMP_BUFFER_MS;
    }
  }

  tick(dtMs: number) {
    const now = this.ctx.now();
    const t = (now - this.t0) / 1000;
    const dt = dtMs / 1000;
    const wz = wallZ(this.course, t);

    for (const r of this.runners) {
      if (r.out) continue;
      const stunned = now < r.stunnedUntil;

      // 수평 이동
      const resp = Math.min(1, (r.grounded ? GROUND_RESPONSE : AIR_RESPONSE) * dt);
      if (!stunned && !r.falling) {
        r.vx += (r.inX * RUN_SPEED - r.vx) * resp;
        r.vz += (r.inZ * RUN_SPEED - r.vz) * resp;
        if (Math.hypot(r.inX, r.inZ) > 0.2) r.rot = Math.atan2(r.inX, r.inZ);
      } else {
        // 기절 중: 미끄러지며 멈춤
        r.vx *= 1 - Math.min(1, 3 * dt);
        r.vz *= 1 - Math.min(1, 3 * dt);
      }
      r.x += r.vx * dt;
      r.z += r.vz * dt;

      // 점프 (바닥 or 막 벗어난 직후)
      const canJump = r.grounded || (now - r.lastGroundAt < COYOTE_MS && !r.falling && r.vy <= 0);
      if (now < r.jumpUntil && canJump && !stunned) {
        r.vy = JUMP_V;
        r.grounded = false;
        r.jumpUntil = 0;
      }

      // 수직
      r.vy -= GRAVITY * dt;
      r.y += r.vy * dt;
      const supported = !r.falling && onFloor(this.course, r.x, r.z, R * 0.5);
      if (supported && r.y <= 0 && r.y > -0.6) {
        r.y = 0;
        r.vy = 0;
        r.grounded = true;
        r.lastGroundAt = now;
      } else {
        r.grounded = false;
        if (r.y < -0.6) r.falling = true;
      }

      // 점프대
      if (r.grounded) {
        for (const o of this.course.obstacles) {
          if (o.type !== "pad") continue;
          if (Math.abs(r.x - o.x) < o.w / 2 && Math.abs(r.z - o.z) < o.d / 2) {
            r.vy = PAD_V;
            r.vz = Math.min(r.vz, -PAD_FORWARD);
            r.grounded = false;
          }
        }
      }

      this.collideObstacles(r, t, now);

      // 탈락: 롤러 / 낙하
      if (!r.finished && r.z > wz - R * 0.6) this.eliminate(r, now, "crushed");
      else if (r.y < OUT_Y) this.eliminate(r, now, "fell");

      // 결승
      if (!r.out && !r.finished && r.z < this.course.finishZ) {
        r.finished = true;
        r.finishOrder = ++this.finishCount;
      }
      // 코스 끝 벽
      if (r.z < this.course.endZ + R) {
        r.z = this.course.endZ + R;
        r.vz = Math.max(0, r.vz);
      }
    }

    this.separate();
    this.sync();
  }

  private collideObstacles(r: Runner, t: number, now: number) {
    for (const o of this.course.obstacles) {
      if (o.type === "box" || o.type === "slider") {
        if (r.y >= o.h) continue;
        const ox = o.type === "slider" ? sliderX(o, t) : o.x;
        this.pushOutOfBox(r, ox, o.z, o.w, o.d);
        if (o.type === "slider") {
          // 미는 벽에 붙어 있으면 같이 밀려남
          const vx = (sliderX(o, t + 0.05) - ox) / 0.05;
          if (Math.abs(r.z - o.z) < o.d / 2 + R && Math.abs(r.x - ox) < o.w / 2 + R + 0.05) r.vx += vx * 0.15;
        }
      } else if (o.type === "sweeper") {
        if (r.y >= o.h) continue;
        this.hitSweeper(r, o, t, now);
      }
    }
  }

  private pushOutOfBox(r: Runner, bx: number, bz: number, w: number, d: number) {
    const cx = Math.max(bx - w / 2, Math.min(r.x, bx + w / 2));
    const cz = Math.max(bz - d / 2, Math.min(r.z, bz + d / 2));
    let dx = r.x - cx;
    let dz = r.z - cz;
    let dist = Math.hypot(dx, dz);
    if (dist >= R) return;
    if (dist < 1e-4) {
      // 중심이 상자 안: 가장 가까운 면으로
      const pen = [bx + w / 2 - r.x, r.x - (bx - w / 2), bz + d / 2 - r.z, r.z - (bz - d / 2)];
      const m = pen.indexOf(Math.min(...pen));
      dx = [1, -1, 0, 0][m];
      dz = [0, 0, 1, -1][m];
      dist = 0;
      r.x += dx * (pen[m] + R);
      r.z += dz * (pen[m] + R);
    } else {
      const k = (R - dist) / dist;
      r.x += dx * k;
      r.z += dz * k;
      dx /= dist;
      dz /= dist;
    }
    const into = r.vx * dx + r.vz * dz;
    if (into < 0) {
      r.vx -= into * dx;
      r.vz -= into * dz;
    }
  }

  private hitSweeper(r: Runner, o: Extract<Obstacle, { type: "sweeper" }>, t: number, now: number) {
    if (now < r.hitCooldown) return;
    const a = sweeperAngle(o, t);
    const ux = Math.sin(a);
    const uz = Math.cos(a);
    // 막대는 축에서 양쪽으로 len만큼
    const px = r.x - o.x;
    const pz = r.z - o.z;
    const along = Math.max(-o.len, Math.min(o.len, px * ux + pz * uz));
    const qx = o.x + ux * along;
    const qz = o.z + uz * along;
    if (Math.hypot(r.x - qx, r.z - qz) > R + 0.2) return;
    // 막대가 움직이는 방향으로 튕김
    const sign = Math.sign(along) || 1;
    const tx = uz * o.dir * sign;
    const tz = -ux * o.dir * sign;
    const speed = SWEEP_KNOCK * (0.5 + Math.abs(along) / o.len);
    r.vx = tx * speed;
    r.vz = tz * speed;
    r.vy = 4;
    r.grounded = false;
    r.stunnedUntil = now + SWEEP_STUN_MS;
    r.hitCooldown = now + 700;
  }

  private separate() {
    const alive = this.runners.filter((r) => !r.out);
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i];
        const b = alive[j];
        if (Math.abs(a.y - b.y) > 1) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1e-4;
        const overlap = 2 * R - dist;
        if (overlap <= 0) continue;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * overlap * 0.5;
        a.z -= nz * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.z += nz * overlap * 0.5;
        // 부딪히면 살짝 튕김 (몸싸움)
        const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rel < 0) {
          const imp = -rel * 0.7;
          a.vx -= imp * nx;
          a.vz -= imp * nz;
          b.vx += imp * nx;
          b.vz += imp * nz;
        }
      }
    }
  }

  private eliminate(r: Runner, now: number, how: "crushed" | "fell") {
    r.out = true;
    r.outAt = now - this.t0;
    const p = this.player(r.id);
    p.flag = how === "crushed" ? "crushed" : "fell";
  }

  private sync() {
    const now = this.ctx.now();
    for (const r of this.runners) {
      const p = this.player(r.id);
      p.x = r.x;
      p.y = r.y;
      p.z = r.z;
      p.rot = r.rot;
      p.stun = now < r.stunnedUntil;
      if (r.finished && !r.out) {
        p.flag = "finish";
        p.value = r.finishOrder;
      }
    }
  }

  isFinished() {
    return this.runners.every((r) => r.out || r.finished);
  }

  botTick() {
    const now = this.ctx.now();
    const t = (now - this.t0) / 1000;
    for (const id of this.ctx.bots) {
      const r = this.runners.find((x) => x.id === id);
      if (!r || r.out) continue;
      if (r.finished) {
        this.onInput(id, { type: "move", x: 0, z: 0 });
        continue;
      }
      // 앞쪽 몇 지점을 보고 갈 수 있는 x(차선)를 고름
      const lanes = [-3.2, -2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4, 3.2];
      const score = (lx: number) => {
        let s = -Math.abs(lx - r.x) * 0.4;
        for (const ahead of [1, 2, 3, 4.5]) {
          const zz = r.z - ahead;
          if (!onFloor(this.course, lx, zz, 0)) s -= ahead < 2.5 ? 2 : 1;
          for (const o of this.course.obstacles) {
            if (o.type === "box" || o.type === "slider") {
              const ox = o.type === "slider" ? sliderX(o, t + ahead / 6) : o.x;
              if (Math.abs(lx - ox) < o.w / 2 + 0.6 && Math.abs(zz - o.z) < o.d / 2 + 0.6) s -= 5;
            }
          }
        }
        return s;
      };
      let best = this.botLane[id] ?? 0;
      let bestS = score(best) + 0.6; // 차선 유지 선호
      for (const lx of lanes) {
        const s = score(lx);
        if (s > bestS) {
          bestS = s;
          best = lx;
        }
      }
      this.botLane[id] = best;
      const dx = best - r.x;
      const mx = Math.max(-1, Math.min(1, dx * 1.5));
      this.onInput(id, { type: "move", x: mx, z: -1 });
      // 바로 앞이 구멍이거나 낮은 막대가 다가오면 점프 (봇은 가끔 실수)
      const gapAhead = !onFloor(this.course, r.x, r.z - 1.1, 0) && onFloor(this.course, r.x, r.z, 0);
      let barNear = false;
      for (const o of this.course.obstacles) {
        if (o.type !== "sweeper") continue;
        if (Math.hypot(r.x - o.x, r.z - o.z) < o.len + 1) {
          const a = sweeperAngle(o, t + 0.18);
          const ux = Math.sin(a);
          const uz = Math.cos(a);
          const along = Math.max(-o.len, Math.min(o.len, (r.x - o.x) * ux + (r.z - o.z) * uz));
          if (Math.hypot(r.x - (o.x + ux * along), r.z - (o.z + uz * along)) < 0.9) barNear = true;
        }
      }
      if ((gapAhead || barNear) && Math.random() < 0.9) this.onInput(id, { type: "action", kind: "a" });
    }
  }

  result(): RoundResult {
    return {
      kind: "ffa",
      ranking: this.rankBy((id) => {
        const r = this.runners.find((x) => x.id === id)!;
        if (r.finished && !r.out) return 1e9 - r.finishOrder;
        if (!r.out) return 1e8 - r.z * 10; // 앞서 있을수록(z가 작을수록) 높음
        return r.outAt;
      }),
    };
  }
}

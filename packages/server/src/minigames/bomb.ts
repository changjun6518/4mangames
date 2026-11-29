// 폭탄 돌리기 (개인전). 폭탄을 든 사람이 다른 사람과 부딪히면 폭탄이 넘어감.
// 남은 시간은 안 보임 (마지막 3초만 심지가 빨리 깜빡임). 터질 때 들고 있던 사람은 날아가서 탈락.
// 한 명 남을 때까지 새 폭탄이 계속 등장. 늦게 탈락할수록 높은 순위.
import { ARENA_RADIUS, PLAYER_RADIUS } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { splitByMass } from "../core/bodies.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

// ---- 튜닝 값
const DURATION_MS = 90000;
const FUSE_MIN = 7000;
const FUSE_MAX = 14000;
const WARN_MS = 3000;
const NEXT_BOMB_DELAY = 1800;
const WALK_SPEED = 5;
/** 폭탄 든 사람은 조금 빠름 (쫓아가서 넘기라고) */
const HOLDER_SPEED = 5.8;
const RESPONSE = 10;
const DASH_SPEED = 12;
const DASH_MS = 200;
const DASH_COOLDOWN_MS = 1600;
/** 받은 직후 되넘기기 금지 시간 */
const PASS_BACK_LOCK_MS = 1500;
/** 폭탄을 받은 직후 이 시간 동안은 아무에게도 못 넘김 (받자마자 바로 넘기기 방지) */
const HOLD_LOCK_MS = 1000;
const R = PLAYER_RADIUS;
const WALL = ARENA_RADIUS - R;

interface P {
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
  dashUntil: number;
  dashReadyAt: number;
  out: boolean;
  outAt: number;
  /** 이 사람에게서 폭탄을 받을 수 없는 시각 (되넘기기 방지) */
  lockFrom: Record<string, number>;
}

export class BombPass extends Minigame {
  readonly id = "bomb";
  readonly mode = "ffa" as const;
  readonly durationMs = DURATION_MS;

  private p: P[] = [];
  private t0 = 0;
  private holder = "";
  /** 이 시각 전에는 폭탄을 넘길 수 없음 */
  private passLockUntil = 0;
  private explodeAt = 0;
  private nextBombAt = 0;
  private outOrder = 0;

  setup() {
    const n = this.ctx.players.length;
    this.p = this.ctx.players.map((id, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 4;
      const x = Math.sin(a) * 3.5;
      const z = Math.cos(a) * 3.5;
      return { id, x, y: 0, z, vx: 0, vy: 0, vz: 0, inX: 0, inZ: 0, rot: Math.atan2(-x, -z), dashUntil: 0, dashReadyAt: 0, out: false, outAt: 0, lockFrom: {} };
    });
    this.sync();
  }

  start() {
    this.t0 = this.ctx.now();
    this.ctx.state.gameT0 = this.t0;
    this.nextBombAt = this.t0 + 800;
  }

  onInput(playerId: string, input: MinigameInput) {
    const p = this.p.find((x) => x.id === playerId);
    if (!p || p.out) return;
    const now = this.ctx.now();
    if (input.type === "move") {
      const len = Math.hypot(input.x, input.z);
      const k = len > 1 ? 1 / len : 1;
      p.inX = input.x * k;
      p.inZ = input.z * k;
    } else if (input.type === "action" && now >= p.dashReadyAt) {
      if (Math.hypot(p.inX, p.inZ) > 0.2) p.rot = Math.atan2(p.inX, p.inZ);
      p.dashUntil = now + DASH_MS;
      p.dashReadyAt = now + DASH_COOLDOWN_MS;
      p.vx = Math.sin(p.rot) * DASH_SPEED;
      p.vz = Math.cos(p.rot) * DASH_SPEED;
    }
  }

  private alive() {
    return this.p.filter((p) => !p.out);
  }

  tick(dtMs: number) {
    const now = this.ctx.now();
    const dt = dtMs / 1000;

    // 새 폭탄
    if (!this.holder && now >= this.nextBombAt && this.alive().length > 1) {
      const alive = this.alive();
      this.holder = alive[Math.floor(Math.random() * alive.length)].id;
      this.explodeAt = now + FUSE_MIN + Math.random() * (FUSE_MAX - FUSE_MIN);
      const h = this.p.find((x) => x.id === this.holder)!;
      this.event("newbomb", h.x, h.z);
    }

    // 폭발
    if (this.holder && now >= this.explodeAt) {
      const h = this.p.find((x) => x.id === this.holder)!;
      h.out = true;
      h.outAt = ++this.outOrder;
      const d = Math.hypot(h.x, h.z) || 1;
      h.vx = (h.x / d) * 7;
      h.vz = (h.z / d) * 7;
      h.vy = 11;
      this.event("boom", h.x, h.z);
      // 근처 사람들은 밀려남
      for (const o of this.alive()) {
        const dx = o.x - h.x;
        const dz = o.z - h.z;
        const dd = Math.hypot(dx, dz) || 1;
        if (dd < 2.5) {
          o.vx += (dx / dd) * (2.5 - dd) * 5;
          o.vz += (dz / dd) * (2.5 - dd) * 5;
        }
      }
      this.holder = "";
      this.nextBombAt = now + NEXT_BOMB_DELAY;
    }

    for (const p of this.p) {
      if (p.out) {
        // 날아가는 중
        p.vy -= 22 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        continue;
      }
      const dashing = now < p.dashUntil;
      if (!dashing) {
        const speed = p.id === this.holder ? HOLDER_SPEED : WALK_SPEED;
        const fast = Math.hypot(p.vx, p.vz) > speed + 0.5;
        const resp = Math.min(1, (fast ? 3 : RESPONSE) * dt);
        p.vx += (p.inX * speed - p.vx) * resp;
        p.vz += (p.inZ * speed - p.vz) * resp;
        if (Math.hypot(p.inX, p.inZ) > 0.2) p.rot = Math.atan2(p.inX, p.inZ);
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      const d = Math.hypot(p.x, p.z);
      if (d > WALL) {
        const nx = p.x / d;
        const nz = p.z / d;
        p.x = nx * WALL;
        p.z = nz * WALL;
        const out = p.vx * nx + p.vz * nz;
        if (out > 0) {
          p.vx -= 1.5 * out * nx;
          p.vz -= 1.5 * out * nz;
        }
      }
    }
    this.collide(now);
    this.sync();
  }

  private collide(now: number) {
    const live = this.alive();
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1e-4;
        if (dist >= 2 * R + 0.08) continue;
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = Math.max(0, 2 * R - dist);
        // 버티는 사람은 무거워서 잘 안 밀림 (길막)
        const [ka, kb] = splitByMass(a, b);
        a.x -= nx * overlap * ka;
        a.z -= nz * overlap * ka;
        b.x += nx * overlap * kb;
        b.z += nz * overlap * kb;
        const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rel < 0) {
          const imp = -rel * 0.8;
          a.vx -= imp * nx * 2 * ka;
          a.vz -= imp * nz * 2 * ka;
          b.vx += imp * nx * 2 * kb;
          b.vz += imp * nz * 2 * kb;
        }
        // 폭탄 넘기기
        if (now < this.passLockUntil) continue;
        if (this.holder === a.id && now >= (b.lockFrom[a.id] ?? 0)) this.pass(a, b, now);
        else if (this.holder === b.id && now >= (a.lockFrom[b.id] ?? 0)) this.pass(b, a, now);
      }
    }
  }

  private pass(from: P, to: P, now: number) {
    this.holder = to.id;
    // 받은 사람은 잠깐 준 사람에게 되넘길 수 없음
    from.lockFrom[to.id] = now + PASS_BACK_LOCK_MS;
    this.passLockUntil = now + HOLD_LOCK_MS;
    this.event("pass", to.x, to.z);
  }

  private event(kind: string, x: number, z: number) {
    this.ctx.state.cue = `${kind}:${x.toFixed(2)}:${z.toFixed(2)}`;
    this.ctx.state.cueSeq++;
  }

  private sync() {
    const now = this.ctx.now();
    for (const p of this.p) {
      const pl = this.player(p.id);
      pl.x = p.x;
      pl.y = p.y;
      pl.z = p.z;
      pl.rot = p.rot;
      pl.role = p.id === this.holder ? "bomb" : "";
      pl.flag = p.out ? "boom" : now < p.dashUntil ? "dash" : "";
      pl.stun = false;
      // 1 = 곧 터짐 (심지 빨리 깜빡임), +2 = 방금 받아서 아직 못 넘김. 정확한 시간은 안 보냄
      pl.react = p.id === this.holder ? (this.explodeAt - now < WARN_MS ? 1 : 0) + (now < this.passLockUntil ? 2 : 0) : 0;
      pl.value = p.out ? 0 : 1;
    }
  }

  isFinished() {
    // 마지막 폭발로 날아가는 모습까지 보이게
    return this.settled(this.alive().length <= 1 && !this.holder, 1800);
  }

  botTick() {
    const now = this.ctx.now();
    for (const id of this.ctx.bots) {
      const me = this.p.find((x) => x.id === id);
      if (!me || me.out) continue;
      const others = this.alive().filter((x) => x.id !== id);
      let mx = 0;
      let mz = 0;
      if (this.holder === id) {
        // 가장 가까운 사람 쫓아가기
        const t = others.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
        if (t) {
          const d = Math.hypot(t.x - me.x, t.z - me.z) || 1;
          mx = (t.x - me.x) / d;
          mz = (t.z - me.z) / d;
          if (d < 2 && now >= me.dashReadyAt && Math.random() < 0.05) {
            this.onInput(id, { type: "move", x: mx, z: mz });
            this.onInput(id, { type: "action", kind: "a" });
            continue;
          }
        }
      } else if (this.holder) {
        // 폭탄 든 사람에게서 도망 (벽 쪽은 피함)
        const h = this.p.find((x) => x.id === this.holder)!;
        const dx = me.x - h.x;
        const dz = me.z - h.z;
        const d = Math.hypot(dx, dz) || 1;
        mx = dx / d - me.x * 0.12;
        mz = dz / d - me.z * 0.12;
        if (d < 1.6 && now >= me.dashReadyAt && Math.random() < 0.1) {
          this.onInput(id, { type: "move", x: mx, z: mz });
          this.onInput(id, { type: "action", kind: "a" });
          continue;
        }
      } else {
        mx = -me.x * 0.1;
        mz = -me.z * 0.1;
      }
      const l = Math.hypot(mx, mz) || 1;
      const sp = Math.min(1, l) * 0.85;
      this.onInput(id, { type: "move", x: (mx / l) * sp, z: (mz / l) * sp });
    }
  }

  result(): RoundResult {
    return {
      kind: "ffa",
      ranking: this.rankBy((id) => {
        const p = this.p.find((x) => x.id === id)!;
        return p.out ? p.outAt : 1000;
      }),
    };
  }
}

// 왕관 쟁탈전 (개인전). 왕관을 쓰고 있는 시간이 점수. 돌진으로 들이받으면 왕관이 튕겨 나가고 누구든 주울 수 있음.
// 왕관을 쓴 사람은 조금 느리지만 방어로 되받아칠 수 있음 → 언제 들이받고 언제 막을지 심리전.
// 먼저 20초를 채우거나, 50초 뒤 가장 오래 쓴 사람이 1등.
import { ARENA_RADIUS, PLAYER_RADIUS } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { splitByMass } from "../core/bodies.ts";
import { Item } from "../rooms/schema.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

// ---- 튜닝 값
const DURATION_MS = 50000;
const WIN_HOLD_MS = 20000;
const WALK_SPEED = 5;
/** 왕관을 쓰면 느려짐 */
const CROWN_SPEED = 4.2;
const BLOCK_WALK_SPEED = 1.4;
const RESPONSE = 10;
const SLIDE_FRICTION = 3.2;
const DASH_SPEED = 14;
const DASH_MS = 220;
const DASH_COOLDOWN_MS = 1000;
const BLOCK_MS = 650;
const BLOCK_COOLDOWN_MS = 1300;
const HIT_KNOCK = 8.5;
const PARRY_KNOCK = 9;
const CLASH_KNOCK = 7;
const HIT_STUN_MS = 450;
const PARRY_STUN_MS = 750;
/** 왕관을 막 주운 사람은 잠깐 안 뺏김 (핑퐁 방지) */
const GRAB_PROTECT_MS = 900;
/** 떨어진 왕관을 다시 주울 수 있기까지 (떨군 본인은 더 길게) */
const CROWN_PICKUP_DELAY = 350;
const CROWN_OWNER_DELAY = 6000;
const CROWN_PICKUP_RADIUS = 0.85;
const CROWN_GRAVITY = 20;
const R = PLAYER_RADIUS;
const WALL = ARENA_RADIUS - R;

interface Fighter {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  inX: number;
  inZ: number;
  rot: number;
  dashUntil: number;
  dashReadyAt: number;
  blockUntil: number;
  blockReadyAt: number;
  stunnedUntil: number;
  hitThisDash: Set<string>;
  /** 쿨타임/기절 중에 누른 버튼 (0.3초 안에 가능해지면 실행) */
  queued: { kind: "a" | "b"; at: number } | null;
  wasDashing: boolean;
  heldMs: number;
  protectUntil: number;
}

interface Crown {
  holder: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  pickableAt: number;
  droppedBy: string;
  ownerPickableAt: number;
}

export class CrownGrab extends Minigame {
  readonly id = "crown";
  readonly mode = "ffa" as const;
  readonly durationMs = DURATION_MS;

  private f: Fighter[] = [];
  private crown: Crown = { holder: "", x: 0, y: 3, z: 0, vx: 0, vy: 0, vz: 0, pickableAt: 0, droppedBy: "", ownerPickableAt: 0 };
  private bot: Record<string, { nextThink: number; jitter: number }> = {};

  setup() {
    const n = this.ctx.players.length;
    this.f = this.ctx.players.map((id, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 4;
      const x = Math.sin(a) * 4;
      const z = Math.cos(a) * 4;
      return {
        id,
        x,
        z,
        vx: 0,
        vz: 0,
        inX: 0,
        inZ: 0,
        rot: Math.atan2(-x, -z),
        dashUntil: 0,
        dashReadyAt: 0,
        blockUntil: 0,
        blockReadyAt: 0,
        stunnedUntil: 0,
        hitThisDash: new Set(),
        queued: null,
        wasDashing: false,
        heldMs: 0,
        protectUntil: 0,
      };
    });
    // 왕관은 가운데 하늘에서 떨어짐
    this.crown = { holder: "", x: 0, y: 4, z: 0, vx: 0, vy: 0, vz: 0, pickableAt: 0, droppedBy: "", ownerPickableAt: 0 };
    const item = new Item();
    item.kind = "crown";
    this.ctx.state.items.set("crown", item);
    this.sync();
  }

  onInput(playerId: string, input: MinigameInput) {
    const f = this.f.find((x) => x.id === playerId);
    if (!f) return;
    const now = this.ctx.now();
    if (input.type === "move") {
      const len = Math.hypot(input.x, input.z);
      const k = len > 1 ? 1 / len : 1;
      f.inX = input.x * k;
      f.inZ = input.z * k;
      return;
    }
    if (input.type !== "action") return;
    // 기절 중이거나 쿨타임이 곧 끝나면 입력을 잠깐 기억했다가 바로 실행 (눌렀는데 안 나가는 느낌 방지)
    if (now < f.stunnedUntil || (input.kind === "a" && now < f.dashReadyAt) || (input.kind === "b" && now < f.blockReadyAt)) {
      f.queued = { kind: input.kind, at: now };
      return;
    }
    this.doAction(f, input.kind, now);
  }

  private doAction(f: Fighter, kind: "a" | "b", now: number) {
    if (kind === "a" && now >= f.dashReadyAt && now >= f.blockUntil) {
      if (Math.hypot(f.inX, f.inZ) > 0.2) f.rot = Math.atan2(f.inX, f.inZ);
      f.dashUntil = now + DASH_MS;
      f.dashReadyAt = now + DASH_COOLDOWN_MS;
      f.hitThisDash.clear();
      f.vx = Math.sin(f.rot) * DASH_SPEED;
      f.vz = Math.cos(f.rot) * DASH_SPEED;
    } else if (kind === "b" && now >= f.blockReadyAt && now >= f.dashUntil) {
      f.blockUntil = now + BLOCK_MS;
      f.blockReadyAt = now + BLOCK_COOLDOWN_MS;
    }
  }

  tick(dtMs: number) {
    const now = this.ctx.now();
    for (const f of this.f) {
      if (!f.queued) continue;
      if (now - f.queued.at > 300) f.queued = null;
      else if (now >= f.stunnedUntil && now >= (f.queued.kind === "a" ? f.dashReadyAt : f.blockReadyAt)) {
        const k = f.queued.kind;
        f.queued = null;
        this.doAction(f, k, now);
      }
    }
    const dt = dtMs / 1000;

    for (const f of this.f) {
      const dashing = now < f.dashUntil;
      const blocking = now < f.blockUntil;
      const stunned = now < f.stunnedUntil;
      if (!dashing && f.wasDashing && !stunned) {
        const sp = Math.hypot(f.vx, f.vz);
        if (sp > WALK_SPEED * 0.6) {
          f.vx *= (WALK_SPEED * 0.6) / sp;
          f.vz *= (WALK_SPEED * 0.6) / sp;
        }
      }
      f.wasDashing = dashing;
      if (dashing) {
        // 방향 고정
      } else if (stunned) {
        const k = Math.max(0, 1 - SLIDE_FRICTION * dt);
        f.vx *= k;
        f.vz *= k;
      } else {
        const speed = blocking ? BLOCK_WALK_SPEED : this.crown.holder === f.id ? CROWN_SPEED : WALK_SPEED;
        const fast = Math.hypot(f.vx, f.vz) > WALK_SPEED + 0.5;
        const resp = Math.min(1, (fast ? 2.5 : RESPONSE) * dt);
        f.vx += (f.inX * speed - f.vx) * resp;
        f.vz += (f.inZ * speed - f.vz) * resp;
        if (!blocking && Math.hypot(f.inX, f.inZ) > 0.2) f.rot = Math.atan2(f.inX, f.inZ);
      }
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      // 벽: 튕겨 나옴 (떨어지지 않음)
      const d = Math.hypot(f.x, f.z);
      if (d > WALL) {
        const nx = f.x / d;
        const nz = f.z / d;
        f.x = nx * WALL;
        f.z = nz * WALL;
        const out = f.vx * nx + f.vz * nz;
        if (out > 0) {
          f.vx -= 1.6 * out * nx;
          f.vz -= 1.6 * out * nz;
        }
      }
      if (this.crown.holder === f.id) f.heldMs += dtMs;
    }

    this.collide(now);
    this.updateCrown(dt, now);
    this.sync();
  }

  private updateCrown(dt: number, now: number) {
    const c = this.crown;
    if (c.holder) {
      const h = this.f.find((x) => x.id === c.holder)!;
      c.x = h.x;
      c.z = h.z;
      c.y = 1.55;
      return;
    }
    // 날아가는 중 / 바닥
    c.vy -= CROWN_GRAVITY * dt;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    c.y += c.vy * dt;
    if (c.y <= 0.3) {
      c.y = 0.3;
      if (c.vy < -3) c.vy = -c.vy * 0.35; // 통통 튐
      else c.vy = 0;
      c.vx *= 0.85;
      c.vz *= 0.85;
    }
    const d = Math.hypot(c.x, c.z);
    if (d > ARENA_RADIUS - 0.5) {
      c.x *= (ARENA_RADIUS - 0.5) / d;
      c.z *= (ARENA_RADIUS - 0.5) / d;
      c.vx = -c.vx * 0.5;
      c.vz = -c.vz * 0.5;
    }
    if (now < c.pickableAt || c.y > 1.4) return;
    // 가장 가까운 사람이 주움 (기절 중이면 못 주움)
    let best: Fighter | null = null;
    let bestD = CROWN_PICKUP_RADIUS;
    for (const f of this.f) {
      if (now < f.stunnedUntil) continue;
      // 뺏긴 사람은 다른 누군가 한 번 주울 때까지 못 주움 (아무도 안 주우면 6초 뒤 허용)
      if (f.id === c.droppedBy && now < c.ownerPickableAt) continue;
      const dd = Math.hypot(f.x - c.x, f.z - c.z);
      if (dd < bestD) {
        bestD = dd;
        best = f;
      }
    }
    if (best) {
      c.holder = best.id;
      c.droppedBy = "";
      best.protectUntil = now + GRAB_PROTECT_MS;
      this.event("grab", best.x, best.z);
    }
  }

  private dropCrown(from: Fighter, nx: number, nz: number, now: number) {
    const c = this.crown;
    if (c.holder !== from.id) return;
    c.holder = "";
    c.x = from.x;
    c.z = from.z;
    c.y = 1.55;
    c.vx = nx * 4.5 + (Math.random() - 0.5) * 2;
    c.vz = nz * 4.5 + (Math.random() - 0.5) * 2;
    c.vy = 6;
    c.pickableAt = now + CROWN_PICKUP_DELAY;
    c.droppedBy = from.id;
    c.ownerPickableAt = now + CROWN_OWNER_DELAY;
  }

  private collide(now: number) {
    for (let i = 0; i < this.f.length; i++) {
      for (let j = i + 1; j < this.f.length; j++) {
        const a = this.f[i];
        const b = this.f[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1e-4;
        if (dist >= 2 * R + 0.05) continue;
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = Math.max(0, 2 * R - dist);
        // 버티는 사람은 무거워서 잘 안 밀림 (길막)
        const [ka, kb] = splitByMass(a, b);
        a.x -= nx * overlap * ka;
        a.z -= nz * overlap * ka;
        b.x += nx * overlap * kb;
        b.z += nz * overlap * kb;

        const aDash = now < a.dashUntil && !a.hitThisDash.has(b.id);
        const bDash = now < b.dashUntil && !b.hitThisDash.has(a.id);
        if (aDash && bDash) {
          this.knock(a, -nx, -nz, CLASH_KNOCK, HIT_STUN_MS, now);
          this.knock(b, nx, nz, CLASH_KNOCK, HIT_STUN_MS, now);
          a.hitThisDash.add(b.id);
          b.hitThisDash.add(a.id);
          this.event("clash", (a.x + b.x) / 2, (a.z + b.z) / 2);
          if (now >= a.protectUntil) this.dropCrown(a, -nx, -nz, now);
          if (now >= b.protectUntil) this.dropCrown(b, nx, nz, now);
        } else if (aDash) {
          this.dashHit(a, b, nx, nz, now);
        } else if (bDash) {
          this.dashHit(b, a, -nx, -nz, now);
        } else {
          const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (rel < 0) {
            const imp = -rel * 0.75;
            a.vx -= imp * nx * 2 * ka;
            a.vz -= imp * nz * 2 * ka;
            b.vx += imp * nx * 2 * kb;
            b.vz += imp * nz * 2 * kb;
          }
        }
      }
    }
  }

  private dashHit(attacker: Fighter, victim: Fighter, nx: number, nz: number, now: number) {
    attacker.hitThisDash.add(victim.id);
    attacker.dashUntil = 0;
    const blocking = now < victim.blockUntil;
    const facing = Math.sin(victim.rot) * -nx + Math.cos(victim.rot) * -nz;
    // 방어 중이면 거의 모든 방향에서 되받아치기 (바로 뒤만 아님). 막는 순간 공격자 쪽으로 몸을 돌림
    if (blocking) victim.rot = Math.atan2(-nx, -nz);
    if (blocking && facing > -0.6) {
      // 되받아치기: 돌진한 쪽이 튕기고, 그쪽이 왕관을 쓰고 있었다면 떨굼
      this.knock(attacker, -nx, -nz, PARRY_KNOCK, PARRY_STUN_MS, now);
      this.dropCrown(attacker, -nx, -nz, now);
      this.event("parry", victim.x, victim.z);
    } else if (blocking) {
      victim.vx = nx * 4;
      victim.vz = nz * 4;
      this.event("block", victim.x, victim.z);
    } else {
      this.knock(victim, nx, nz, HIT_KNOCK, HIT_STUN_MS, now);
      attacker.vx *= 0.2;
      attacker.vz *= 0.2;
      if (now >= victim.protectUntil) this.dropCrown(victim, nx, nz, now);
      this.event("hit", victim.x, victim.z);
    }
  }

  private knock(f: Fighter, nx: number, nz: number, speed: number, stunMs: number, now: number) {
    f.vx = nx * speed;
    f.vz = nz * speed;
    f.dashUntil = 0;
    f.stunnedUntil = now + stunMs;
    f.blockUntil = 0;
  }

  private event(kind: string, x: number, z: number) {
    this.ctx.state.cue = `${kind}:${x.toFixed(2)}:${z.toFixed(2)}`;
    this.ctx.state.cueSeq++;
  }

  private sync() {
    const now = this.ctx.now();
    for (const f of this.f) {
      const p = this.player(f.id);
      p.x = f.x;
      p.y = 0;
      p.z = f.z;
      p.rot = f.rot;
      p.stun = now < f.stunnedUntil;
      p.flag = now < f.dashUntil ? "dash" : now < f.blockUntil ? "block" : "";
      p.role = this.crown.holder === f.id ? "crown" : "";
      p.value = Math.floor(f.heldMs / 1000);
      p.react = Math.max(0, Math.ceil((f.dashReadyAt - now) / 10));
    }
    const item = this.ctx.state.items.get("crown");
    if (item) {
      // 누가 쓰고 있으면 바닥 왕관은 숨김 (머리 위 왕관은 클라가 그림)
      item.x = this.crown.x;
      item.y = this.crown.holder ? -10 : this.crown.y;
      item.z = this.crown.z;
    }
    this.ctx.state.gameText = `${WIN_HOLD_MS / 1000}`;
  }

  isFinished() {
    return this.f.some((f) => f.heldMs >= WIN_HOLD_MS);
  }

  botTick() {
    const now = this.ctx.now();
    const c = this.crown;
    for (const id of this.ctx.bots) {
      const me = this.f.find((x) => x.id === id);
      if (!me) continue;
      const b = (this.bot[id] ??= { nextThink: 0, jitter: 0 });
      if (now >= b.nextThink) {
        b.nextThink = now + 250 + Math.random() * 250;
        b.jitter = (Math.random() - 0.5) * 1.2;
      }
      const others = this.f.filter((x) => x.id !== id);
      // 날아오는 돌진 막기
      for (const o of others) {
        if (now < o.dashUntil) {
          const d = Math.hypot(o.x - me.x, o.z - me.z);
          const toMe = (Math.sin(o.rot) * (me.x - o.x) + Math.cos(o.rot) * (me.z - o.z)) / (d || 1);
          const chance = c.holder === id ? 0.12 : 0.04;
          if (d < 3 && toMe > 0.7 && Math.random() < chance) {
            me.rot = Math.atan2(o.x - me.x, o.z - me.z);
            this.onInput(id, { type: "action", kind: "b" });
          }
        }
      }
      let tx: number;
      let tz: number;
      if (c.holder === id) {
        // 왕관 쓴 봇: 가장 가까운 적 반대쪽으로 도망, 벽 쪽은 피함
        const near = others.sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0];
        tx = me.x + (me.x - (near?.x ?? 0)) - me.x * 0.6;
        tz = me.z + (me.z - (near?.z ?? 0)) - me.z * 0.6;
      } else if (!c.holder) {
        tx = c.x;
        tz = c.z;
      } else {
        const h = this.f.find((x) => x.id === c.holder)!;
        tx = h.x;
        tz = h.z;
        const d = Math.hypot(h.x - me.x, h.z - me.z);
        if (d < 2.4 && now >= me.dashReadyAt && Math.random() < 0.05) {
          this.onInput(id, { type: "move", x: (h.x - me.x) / d, z: (h.z - me.z) / d });
          this.onInput(id, { type: "action", kind: "a" });
          continue;
        }
      }
      const dx = tx - me.x;
      const dz = tz - me.z;
      const d = Math.hypot(dx, dz) || 1;
      const sp = d > 0.3 ? 0.85 : 0;
      this.onInput(id, { type: "move", x: (dx / d) * sp + b.jitter * 0.2, z: (dz / d) * sp - b.jitter * 0.2 });
    }
  }

  result(): RoundResult {
    return { kind: "ffa", ranking: this.rankBy((id) => Math.floor(this.f.find((x) => x.id === id)!.heldMs / 100)) };
  }
}

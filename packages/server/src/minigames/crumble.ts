// 무너지는 바닥 (개인전). 밟은 타일은 잠시 흔들리다 떨어짐. 돌진으로 서로 밀어서 구멍에 빠뜨리기.
// 20초가 지나면 아무도 안 밟은 타일도 바깥부터 무너지기 시작. 마지막까지 남은 사람이 1등.
import { CRUMBLE, PLAYER_RADIUS, crumbleTileAt } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { splitByMass } from "../core/bodies.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

// ---- 튜닝 값
const DURATION_MS = 60000;
const WALK_SPEED = 4.6;
const RESPONSE = 10;
const SLIDE_FRICTION = 3.5;
const DASH_SPEED = 13;
const DASH_MS = 200;
const DASH_COOLDOWN_MS = 1200;
const HIT_KNOCK = 8;
const HIT_STUN_MS = 400;
const CLASH_KNOCK = 6;
/** 이 시간 뒤부터 바깥 타일이 저절로 무너짐 */
const AUTO_START_MS = 20000;
const AUTO_EVERY_MS = 450;
const GRAVITY = 26;
const OUT_Y = -5;
/** 떨어지는 동안은 천천히 (물에 닿을 때까지 약 2초 보이게). 물(y=-5)에 닿는 순간 탈락 */
const FALL_GRAVITY = 2.4;

const R = PLAYER_RADIUS;

interface F {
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
  stunnedUntil: number;
  hitThisDash: Set<string>;
  wasDashing: boolean;
  /** 지금 서 있는 타일 (새 타일에 올라설 때만 금이 감) */
  onTile: number;
  falling: boolean;
  out: boolean;
  outAt: number;
}

export class Crumble extends Minigame {
  readonly id = "crumble";
  readonly mode = "ffa" as const;
  readonly durationMs = DURATION_MS;

  private f: F[] = [];
  /** 0 멀쩡, 1 금 감, 2 흔들림, 3 떨어짐 */
  private tiles: number[] = [];
  private fallAt: number[] = [];
  private t0 = 0;
  private nextAuto = 0;
  private dirty = true;
  private botDir: Record<string, { x: number; z: number; until: number }> = {};

  setup() {
    const N = CRUMBLE.n;
    this.tiles = new Array(N * N).fill(0);
    this.fallAt = new Array(N * N).fill(0);
    const n = this.ctx.players.length;
    const spots = [
      [-1, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [0, -1],
      [0, 1],
    ];
    this.f = this.ctx.players.map((id, i) => {
      const [sx, sz] = spots[i % spots.length];
      const x = sx * CRUMBLE.size * 2.5;
      const z = sz * CRUMBLE.size * 2.5;
      return {
        id,
        x,
        y: 0,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        inX: 0,
        inZ: 0,
        rot: Math.atan2(-x, -z),
        dashUntil: 0,
        dashReadyAt: 0,
        stunnedUntil: 0,
        hitThisDash: new Set(),
        wasDashing: false,
        onTile: -1,
        falling: false,
        out: false,
        outAt: 0,
      };
    });
    void n;
    this.sync();
  }

  start() {
    this.t0 = this.ctx.now();
    this.ctx.state.gameT0 = this.t0;
    this.nextAuto = this.t0 + AUTO_START_MS;
  }

  onInput(playerId: string, input: MinigameInput) {
    const f = this.f.find((x) => x.id === playerId);
    if (!f || f.out || f.falling) return;
    const now = this.ctx.now();
    if (input.type === "move") {
      const len = Math.hypot(input.x, input.z);
      const k = len > 1 ? 1 / len : 1;
      f.inX = input.x * k;
      f.inZ = input.z * k;
    } else if (input.type === "action" && now >= f.dashReadyAt && now >= f.stunnedUntil) {
      if (Math.hypot(f.inX, f.inZ) > 0.2) f.rot = Math.atan2(f.inX, f.inZ);
      f.dashUntil = now + DASH_MS;
      f.dashReadyAt = now + DASH_COOLDOWN_MS;
      f.hitThisDash.clear();
      f.vx = Math.sin(f.rot) * DASH_SPEED;
      f.vz = Math.cos(f.rot) * DASH_SPEED;
    }
  }

  private idx(i: number, j: number) {
    return j * CRUMBLE.n + i;
  }

  /** 타일을 한 단계 약하게: 멀쩡 → 금 감 → 흔들림(곧 떨어짐) */
  private crack(k: number, now: number) {
    if (this.tiles[k] === 0) this.tiles[k] = 1;
    else if (this.tiles[k] === 1) {
      this.tiles[k] = 2;
      this.fallAt[k] = now + CRUMBLE.fallDelayMs;
    } else return;
    this.dirty = true;
  }

  /** 저절로 무너질 때는 바로 흔들림 */
  private collapse(k: number, now: number) {
    if (this.tiles[k] >= 2) return;
    this.tiles[k] = 2;
    this.fallAt[k] = now + CRUMBLE.fallDelayMs;
    this.dirty = true;
  }

  tick(dtMs: number) {
    const now = this.ctx.now();
    const dt = dtMs / 1000;

    // 흔들리던 타일 떨어짐
    for (let k = 0; k < this.tiles.length; k++) {
      if (this.tiles[k] === 2 && now >= this.fallAt[k]) {
        this.tiles[k] = 3;
        this.dirty = true;
      }
    }
    // 시간 지나면 바깥 타일부터 저절로 무너짐
    if (now >= this.nextAuto) {
      this.nextAuto = now + AUTO_EVERY_MS;
      const N = CRUMBLE.n;
      const c = (N - 1) / 2;
      let best = -1;
      let bestD = -1;
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const k = this.idx(i, j);
          if (this.tiles[k] >= 2) continue;
          const d = Math.max(Math.abs(i - c), Math.abs(j - c)) + Math.random() * 0.9;
          if (d > bestD) {
            bestD = d;
            best = k;
          }
        }
      }
      if (best >= 0) this.collapse(best, now);
    }

    for (const f of this.f) {
      if (f.out) continue;
      if (f.falling) {
        f.vy -= FALL_GRAVITY * dt;
        f.y += f.vy * dt;
        f.x += f.vx * dt * 0.4;
        f.z += f.vz * dt * 0.4;
        if (f.y < OUT_Y) {
          f.out = true;
          f.outAt = now - this.t0;
        }
        continue;
      }
      const dashing = now < f.dashUntil;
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
        const fast = Math.hypot(f.vx, f.vz) > WALK_SPEED + 0.5;
        const resp = Math.min(1, (fast ? 2.5 : RESPONSE) * dt);
        f.vx += (f.inX * WALK_SPEED - f.vx) * resp;
        f.vz += (f.inZ * WALK_SPEED - f.vz) * resp;
        if (Math.hypot(f.inX, f.inZ) > 0.2) f.rot = Math.atan2(f.inX, f.inZ);
      }
      f.x += f.vx * dt;
      f.z += f.vz * dt;

      // 발밑 타일: 밟으면 금 가고, 없으면 떨어짐
      const t = crumbleTileAt(f.x, f.z);
      if (!t) {
        f.falling = true;
        f.vy = 1;
        continue;
      }
      const k = this.idx(t.i, t.j);
      if (this.tiles[k] === 3) {
        f.falling = true;
        f.vy = 0;
        continue;
      }
      if (k !== f.onTile) {
        f.onTile = k;
        this.crack(k, now);
      }
    }

    this.collide(now);
    this.sync();
  }

  private collide(now: number) {
    const live = this.f.filter((f) => !f.out && !f.falling);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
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
          this.knock(a, -nx, -nz, CLASH_KNOCK, now);
          this.knock(b, nx, nz, CLASH_KNOCK, now);
          a.hitThisDash.add(b.id);
          b.hitThisDash.add(a.id);
          this.event("clash", (a.x + b.x) / 2, (a.z + b.z) / 2);
        } else if (aDash) {
          a.hitThisDash.add(b.id);
          this.knock(b, nx, nz, HIT_KNOCK, now);
          a.vx *= 0.2;
          a.vz *= 0.2;
          a.dashUntil = 0;
          this.event("hit", b.x, b.z);
        } else if (bDash) {
          b.hitThisDash.add(a.id);
          this.knock(a, -nx, -nz, HIT_KNOCK, now);
          b.vx *= 0.2;
          b.vz *= 0.2;
          b.dashUntil = 0;
          this.event("hit", a.x, a.z);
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

  private knock(f: F, nx: number, nz: number, speed: number, now: number) {
    f.vx = nx * speed;
    f.vz = nz * speed;
    f.dashUntil = 0;
    f.stunnedUntil = now + HIT_STUN_MS;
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
      p.y = f.y;
      p.z = f.z;
      p.rot = f.rot;
      p.stun = now < f.stunnedUntil;
      p.flag = f.out ? "fell" : f.falling ? "falling" : now < f.dashUntil ? "dash" : "";
      p.value = Math.floor((f.out ? f.outAt : now - this.t0) / 1000);
      p.react = Math.max(0, Math.ceil((f.dashReadyAt - now) / 10));
    }
    if (this.dirty) {
      this.ctx.state.gameData = this.tiles.join("");
      this.dirty = false;
    }
  }

  isFinished() {
    const alive = this.f.filter((f) => !f.out && !f.falling).length;
    const stillFalling = this.f.some((f) => f.falling && !f.out);
    return this.settled((this.f.length > 1 ? alive <= 1 : alive === 0) && !stillFalling);
  }

  botTick() {
    const now = this.ctx.now();
    const N = CRUMBLE.n;
    const state = (x: number, z: number) => {
      const t = crumbleTileAt(x, z);
      return t ? this.tiles[t.j * N + t.i] : 3;
    };
    for (const id of this.ctx.bots) {
      const me = this.f.find((x) => x.id === id);
      if (!me || me.out || me.falling) continue;
      const others = this.f.filter((x) => x.id !== id && !x.out && !x.falling);
      const near = others.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
      const here = state(me.x, me.z);
      // 가까운 상대에게 가끔 돌진 (내 뒤쪽이 안전할 때)
      if (near) {
        const d = Math.hypot(near.x - me.x, near.z - me.z);
        if (d < 2.3 && now >= me.dashReadyAt && Math.random() < 0.03) {
          this.onInput(id, { type: "move", x: (near.x - me.x) / d, z: (near.z - me.z) / d });
          this.onInput(id, { type: "action", kind: "a" });
          continue;
        }
      }
      const keep = this.botDir[id];
      if (keep && now < keep.until && state(me.x + keep.x * 0.9, me.z + keep.z * 0.9) <= 1) {
        this.onInput(id, { type: "move", x: keep.x * 0.8, z: keep.z * 0.8 });
        continue;
      }
      // 발밑이 흔들리거나, 가끔 상대 쪽으로 자리 이동. 아니면 가만히 (밟은 적 없는 타일로만 이동)
      const wantMove = here >= 2 || (near && Math.random() < 0.02);
      if (!wantMove) {
        this.onInput(id, { type: "move", x: 0, z: 0 });
        continue;
      }
      let bx = 0;
      let bz = 0;
      let best = -Infinity;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const dx = Math.sin(ang);
        const dz = Math.cos(ang);
        const s1 = state(me.x + dx * CRUMBLE.size, me.z + dz * CRUMBLE.size);
        if (s1 >= 2) continue;
        let score = s1 === 0 ? 2 : 0.5;
        const s2 = state(me.x + dx * CRUMBLE.size * 2, me.z + dz * CRUMBLE.size * 2);
        score += s2 === 0 ? 1 : s2 === 1 ? 0.3 : -1;
        // 가운데 쪽, 상대 쪽을 조금 선호
        score -= Math.hypot(me.x + dx, me.z + dz) * 0.15;
        if (near) score -= Math.hypot(near.x - (me.x + dx), near.z - (me.z + dz)) * 0.05;
        score += Math.random() * 0.3;
        if (score > best) {
          best = score;
          bx = dx;
          bz = dz;
        }
      }
      this.botDir[id] = { x: bx, z: bz, until: now + 280 };
      this.onInput(id, { type: "move", x: bx * 0.8, z: bz * 0.8 });
    }
  }

  result(): RoundResult {
    return {
      kind: "ffa",
      ranking: this.rankBy((id) => {
        const f = this.f.find((x) => x.id === id)!;
        return f.out || f.falling ? f.outAt || this.ctx.now() - this.t0 : 1e9;
      }),
    };
  }
}

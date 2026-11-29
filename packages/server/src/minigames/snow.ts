// 눈싸움 (개인전). 맵에 생기는 큰 눈덩이를 주워서, 원기옥처럼 머리 위로 키운 뒤 던짐.
// 맞으면 1.5초 얼음(그동안 못 움직이고 무적). 3번 맞으면 아웃. 맞히면 1점, 막타(아웃시키면) 3점.
// 한 명 남거나 시간이 끝나면 점수 순으로 순위.
import { ARENA_RADIUS, PLAYER_RADIUS } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { splitByMass } from "../core/bodies.ts";
import { Item } from "../rooms/schema.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

// ---- 튜닝 값
const DURATION_MS = 60000;
const WALK_SPEED = 5;
/** 눈덩이를 들면 조금 느림 */
const CARRY_SPEED = 4.3;
const RESPONSE = 10;
const MAX_HP = 3;
const FREEZE_MS = 1500;
/** 던지기 전 원기옥 모으는 시간 (이동 불가) */
const WINDUP_MS = 400;
const THROW_SPEED = 13;
const BALL_R = 0.45;
const BALL_MAX_RANGE = 14;
/** 맵에 동시에 있는 눈덩이 수, 다시 생기는 간격 */
const MAX_PICKUPS = 3;
const RESPAWN_MS = 1200;
const PICKUP_R = 0.9;
const HIT_POINTS = 1;
const KO_POINTS = 3;
const R = PLAYER_RADIUS;
const WALL = ARENA_RADIUS - R;

interface S {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  inX: number;
  inZ: number;
  rot: number;
  hp: number;
  points: number;
  holding: boolean;
  windupUntil: number;
  frozenUntil: number;
  out: boolean;
  outAt: number;
}

interface Ball {
  id: string;
  owner: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  traveled: number;
}

export class SnowFight extends Minigame {
  readonly id = "snow";
  readonly mode = "ffa" as const;
  readonly durationMs = DURATION_MS;

  private s: S[] = [];
  private pickups = new Map<string, { x: number; z: number }>();
  private balls: Ball[] = [];
  private nextSpawn = 0;
  private seq = 0;
  private outCount = 0;
  private bot: Record<string, { strafe: number; until: number }> = {};

  setup() {
    const n = this.ctx.players.length;
    this.s = this.ctx.players.map((id, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 4;
      const x = Math.sin(a) * 4;
      const z = Math.cos(a) * 4;
      return { id, x, y: 0, z, vx: 0, vz: 0, inX: 0, inZ: 0, rot: Math.atan2(-x, -z), hp: MAX_HP, points: 0, holding: false, windupUntil: 0, frozenUntil: 0, out: false, outAt: 0 };
    });
    // 처음엔 가운데 근처에 눈덩이 3개
    for (let i = 0; i < MAX_PICKUPS; i++) this.spawnPickup(1.5);
    this.sync();
  }

  start() {
    this.ctx.state.gameT0 = this.ctx.now();
  }

  private spawnPickup(maxR = WALL - 0.6) {
    // 사람들과 너무 가깝지 않은 곳
    for (let tries = 0; tries < 20; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * maxR;
      const x = Math.sin(a) * d;
      const z = Math.cos(a) * d;
      if (this.s.some((p) => !p.out && Math.hypot(p.x - x, p.z - z) < 1.2) && tries < 19) continue;
      const id = `p${this.seq++}`;
      this.pickups.set(id, { x, z });
      const it = new Item();
      it.kind = "snow";
      it.x = x;
      it.y = 0.5;
      it.z = z;
      this.ctx.state.items.set(id, it);
      return;
    }
  }

  onInput(playerId: string, input: MinigameInput) {
    const p = this.s.find((x) => x.id === playerId);
    if (!p || p.out) return;
    const now = this.ctx.now();
    if (input.type === "move") {
      const len = Math.hypot(input.x, input.z);
      const k = len > 1 ? 1 / len : 1;
      p.inX = input.x * k;
      p.inZ = input.z * k;
      return;
    }
    if (input.type !== "action") return;
    if (!p.holding || now < p.frozenUntil || now < p.windupUntil) return;
    // 조이스틱 방향으로 조준 (안 누르고 있으면 바라보는 방향)
    if (Math.hypot(p.inX, p.inZ) > 0.2) p.rot = Math.atan2(p.inX, p.inZ);
    p.windupUntil = now + WINDUP_MS;
    this.event("windup", p.x, p.z);
  }

  tick(dtMs: number) {
    const now = this.ctx.now();
    const dt = dtMs / 1000;

    // 눈덩이 다시 생기기
    if (this.pickups.size < MAX_PICKUPS && now >= this.nextSpawn) {
      this.spawnPickup();
      this.nextSpawn = now + RESPAWN_MS;
    }

    for (const p of this.s) {
      if (p.out) continue;
      const frozen = now < p.frozenUntil;
      const winding = now < p.windupUntil;
      // 원기옥이 다 모이면 발사
      if (p.holding && p.windupUntil > 0 && !winding) {
        p.windupUntil = 0;
        p.holding = false;
        this.launch(p);
      }
      const canMove = !frozen && !winding;
      const speed = p.holding ? CARRY_SPEED : WALK_SPEED;
      const resp = Math.min(1, RESPONSE * dt);
      p.vx += ((canMove ? p.inX * speed : 0) - p.vx) * resp;
      p.vz += ((canMove ? p.inZ * speed : 0) - p.vz) * resp;
      if (canMove && Math.hypot(p.inX, p.inZ) > 0.2) p.rot = Math.atan2(p.inX, p.inZ);
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      const d = Math.hypot(p.x, p.z);
      if (d > WALL) {
        p.x *= WALL / d;
        p.z *= WALL / d;
      }
      // 줍기
      if (!p.holding && !frozen) {
        for (const [id, pk] of this.pickups) {
          if (Math.hypot(pk.x - p.x, pk.z - p.z) < PICKUP_R) {
            p.holding = true;
            this.pickups.delete(id);
            this.ctx.state.items.delete(id);
            if (this.nextSpawn < now) this.nextSpawn = now + RESPAWN_MS;
            this.event("grab", p.x, p.z);
            break;
          }
        }
      }
    }
    this.separate();
    this.moveBalls(dt, now);
    this.sync();
  }

  private launch(p: S) {
    const dx = Math.sin(p.rot);
    const dz = Math.cos(p.rot);
    const b: Ball = { id: `b${this.seq++}`, owner: p.id, x: p.x + dx * 0.6, y: 1.6, z: p.z + dz * 0.6, vx: dx * THROW_SPEED, vz: dz * THROW_SPEED, traveled: 0 };
    this.balls.push(b);
    const it = new Item();
    it.kind = "proj";
    this.ctx.state.items.set(b.id, it);
    this.event("throw", p.x, p.z);
  }

  private moveBalls(dt: number, now: number) {
    for (const b of [...this.balls]) {
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.traveled += THROW_SPEED * dt;
      b.y = Math.max(0.6, 1.6 - b.traveled * 0.04);
      let done = b.traveled > BALL_MAX_RANGE || Math.hypot(b.x, b.z) > ARENA_RADIUS + 1;
      if (!done) {
        for (const p of this.s) {
          if (p.out || p.id === b.owner) continue;
          if (Math.hypot(p.x - b.x, p.z - b.z) > R + BALL_R) continue;
          done = true;
          // 얼음 중이면 무적: 눈덩이만 부서짐
          if (now < p.frozenUntil) {
            this.event("block", b.x, b.z);
            break;
          }
          this.hit(this.s.find((x) => x.id === b.owner)!, p, now);
          break;
        }
      }
      if (done) {
        if (b.traveled > BALL_MAX_RANGE || Math.hypot(b.x, b.z) > ARENA_RADIUS + 1) this.event("splat", b.x, b.z);
        this.balls = this.balls.filter((x) => x !== b);
        this.ctx.state.items.delete(b.id);
      }
    }
  }

  private hit(thrower: S, target: S, now: number) {
    target.hp -= 1;
    target.frozenUntil = now + FREEZE_MS;
    target.windupUntil = 0;
    // 들고 있던 눈덩이는 떨어뜨림 (그 자리에 다시 생김)
    if (target.holding) {
      target.holding = false;
      const id = `p${this.seq++}`;
      this.pickups.set(id, { x: target.x, z: target.z });
      const it = new Item();
      it.kind = "snow";
      it.x = target.x;
      it.y = 0.5;
      it.z = target.z;
      this.ctx.state.items.set(id, it);
    }
    if (target.hp <= 0) {
      target.out = true;
      target.outAt = ++this.outCount;
      thrower.points += KO_POINTS;
      this.event("ko", target.x, target.z);
    } else {
      thrower.points += HIT_POINTS;
      this.event("freeze", target.x, target.z);
    }
  }

  private separate() {
    const live = this.s.filter((p) => !p.out);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1e-4;
        const overlap = 2 * R - dist;
        if (overlap <= 0) continue;
        // 버티는 사람은 무거워서 잘 안 밀림 (길막)
        const [ka, kb] = splitByMass(a, b);
        a.x -= (dx / dist) * overlap * ka;
        a.z -= (dz / dist) * overlap * ka;
        b.x += (dx / dist) * overlap * kb;
        b.z += (dz / dist) * overlap * kb;
      }
    }
  }

  private event(kind: string, x: number, z: number) {
    this.ctx.state.cue = `${kind}:${x.toFixed(2)}:${z.toFixed(2)}`;
    this.ctx.state.cueSeq++;
  }

  private sync() {
    const now = this.ctx.now();
    for (const p of this.s) {
      const pl = this.player(p.id);
      pl.x = p.x;
      pl.y = 0;
      pl.z = p.z;
      pl.rot = p.rot;
      pl.role = p.holding ? "snow" : "";
      pl.flag = p.out ? "out" : now < p.frozenUntil ? "frozen" : now < p.windupUntil ? "windup" : "";
      pl.stun = false;
      pl.value = p.points;
      pl.react = p.hp;
    }
    for (const b of this.balls) {
      const it = this.ctx.state.items.get(b.id);
      if (!it) continue;
      it.x = b.x;
      it.y = b.y;
      it.z = b.z;
    }
  }

  isFinished() {
    return this.s.filter((p) => !p.out).length <= (this.s.length > 1 ? 1 : 0);
  }

  botTick() {
    const now = this.ctx.now();
    for (const id of this.ctx.bots) {
      const me = this.s.find((x) => x.id === id);
      if (!me || me.out || now < me.frozenUntil || now < me.windupUntil) continue;
      const enemies = this.s.filter((x) => x.id !== id && !x.out);
      // 날아오는 눈덩이 피하기: 옆으로 비킴
      let dodging = false;
      for (const b of this.balls) {
        if (b.owner === id) continue;
        const rx = me.x - b.x;
        const rz = me.z - b.z;
        const along = (rx * b.vx + rz * b.vz) / THROW_SPEED;
        const side = Math.abs(rx * b.vz - rz * b.vx) / THROW_SPEED;
        if (along > 0 && along < 4 && side < 1 && Math.random() < 0.5) {
          this.onInput(id, { type: "move", x: b.vz / THROW_SPEED, z: -b.vx / THROW_SPEED });
          dodging = true;
          break;
        }
      }
      if (dodging) continue;
      if (!me.holding) {
        // 가장 가까운 눈덩이로
        let best: { x: number; z: number } | null = null;
        let bd = Infinity;
        for (const pk of this.pickups.values()) {
          const d = Math.hypot(pk.x - me.x, pk.z - me.z);
          if (d < bd) {
            bd = d;
            best = pk;
          }
        }
        if (best) {
          const dx = best.x - me.x;
          const dz = best.z - me.z;
          const d = Math.hypot(dx, dz) || 1;
          this.onInput(id, { type: "move", x: (dx / d) * 0.85, z: (dz / d) * 0.85 });
        } else this.onInput(id, { type: "move", x: 0, z: 0 });
        continue;
      }
      // 들고 있으면: 얼지 않은 적 중 가까운 쪽을 노림
      const targets = enemies.filter((e) => now >= e.frozenUntil);
      const t = targets.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
      if (!t) {
        this.onInput(id, { type: "move", x: 0, z: 0 });
        continue;
      }
      const dx = t.x - me.x;
      const dz = t.z - me.z;
      const d = Math.hypot(dx, dz) || 1;
      const plan = (this.bot[id] ??= { strafe: 1, until: 0 });
      if (now > plan.until) {
        plan.strafe = Math.random() < 0.5 ? -1 : 1;
        plan.until = now + 800;
      }
      if (d < 6.5 && Math.random() < 0.06) {
        // 조준 (살짝 빗나가게)
        const ang = Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.25;
        this.onInput(id, { type: "move", x: Math.sin(ang), z: Math.cos(ang) });
        this.onInput(id, { type: "action", kind: "a" });
        continue;
      }
      // 거리 조절하며 옆으로 움직임
      const toward = d > 5 ? 0.8 : d < 3 ? -0.5 : 0;
      const sx = (dz / d) * plan.strafe * 0.6;
      const sz = (-dx / d) * plan.strafe * 0.6;
      this.onInput(id, { type: "move", x: (dx / d) * toward + sx, z: (dz / d) * toward + sz });
    }
  }

  result(): RoundResult {
    // 점수 순, 같으면 오래 살아남은 쪽(아웃 안 됐거나 늦게 아웃), 그다음 남은 체력
    return {
      kind: "ffa",
      ranking: this.rankBy((id) => {
        const p = this.s.find((x) => x.id === id)!;
        return p.points * 1000 + (p.out ? p.outAt * 10 : 900) + p.hp;
      }),
    };
  }
}

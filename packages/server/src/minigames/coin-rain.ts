// 코인 소나기 (개인전). 떨어지는 코인을 주워 많이 모은 순서. 폭탄에 맞으면 기절 + 코인 절반을 흘림.
import { ARENA_RADIUS } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { ringSpawn, setInput, stepBodies, type Body } from "../core/movement.ts";
import { Item } from "../rooms/schema.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

// ---- 튜닝 값
const DURATION_MS = 45000;
/** 스폰 간격 (ms): 시작 → 끝으로 갈수록 촘촘해짐 */
const SPAWN_EVERY_START = 420;
const SPAWN_EVERY_END = 170;
/** 폭탄 비율: 시작 → 끝 */
const BOMB_RATIO_START = 0.15;
const BOMB_RATIO_END = 0.32;
/** 큰 코인(5개짜리) 확률 */
const BIG_COIN_CHANCE = 0.06;
const BIG_COIN_VALUE = 5;
const SPAWN_HEIGHT = 9;
const FALL_SPEED = 7.5;
const GRAVITY = 18;
/** 바닥에 떨어진 코인이 사라지기까지 */
const COIN_LIFETIME = 7000;
const PICKUP_RADIUS = 0.9;
const BLAST_RADIUS = 1.7;
const STUN_MS = 2000;
/** 기절 직후 이 시간 동안은 다시 폭탄에 안 맞음 */
const INVULNERABLE_MS = 3000;
/** 흘린 코인은 이 시간 뒤부터 주울 수 있음 (자기 것 바로 다시 줍기 방지) */
const DROPPED_PICKUP_DELAY = 600;

type Kind = "coin" | "big" | "bomb";

interface Thing {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  landedAt: number;
  pickableAt: number;
}

export class CoinRain extends Minigame {
  readonly id = "coin-rain";
  readonly mode = "ffa" as const;
  readonly durationMs = DURATION_MS;

  private bodies: Body[] = [];
  private things = new Map<string, Thing>();
  private coins: Record<string, number> = {};
  private invulnerableUntil: Record<string, number> = {};
  private startedAt = 0;
  private nextSpawn = 0;
  private seq = 0;
  private botTargets: Record<string, { x: number; z: number; until: number }> = {};

  setup() {
    this.bodies = ringSpawn(this.ctx.players, ARENA_RADIUS * 0.55);
    for (const id of this.ctx.players) this.coins[id] = 0;
    this.syncBodies();
  }

  start() {
    this.startedAt = this.ctx.now();
    this.nextSpawn = this.startedAt + 300;
  }

  onInput(playerId: string, input: MinigameInput) {
    if (input.type !== "move") return;
    const b = this.bodies.find((x) => x.id === playerId);
    if (b) setInput(b, input.x, input.z);
  }

  tick(dtMs: number) {
    const now = this.ctx.now();
    const dt = dtMs / 1000;
    const progress = Math.min(1, (now - this.startedAt) / DURATION_MS);

    // 스폰
    while (now >= this.nextSpawn) {
      this.spawnFalling(progress);
      this.nextSpawn += SPAWN_EVERY_START + (SPAWN_EVERY_END - SPAWN_EVERY_START) * progress;
    }

    stepBodies(this.bodies, dtMs, now);

    // 물건 움직임
    for (const t of [...this.things.values()]) {
      if (t.landedAt === 0) {
        if (t.vy !== 0 || t.vx !== 0 || t.vz !== 0) {
          // 흘린 코인: 포물선
          t.vy -= GRAVITY * dt;
          t.x += t.vx * dt;
          t.z += t.vz * dt;
          t.y += t.vy * dt;
          const d = Math.hypot(t.x, t.z);
          const max = ARENA_RADIUS - 0.4;
          if (d > max) {
            t.x *= max / d;
            t.z *= max / d;
          }
        } else {
          t.y -= FALL_SPEED * dt;
        }
        if (t.y <= 0) {
          t.y = 0;
          t.landedAt = now;
          if (t.kind === "bomb") {
            this.explode(t);
            continue;
          }
        }
      } else if (now - t.landedAt > COIN_LIFETIME) {
        this.remove(t);
        continue;
      }
      // 줍기: 바닥 근처(낮게 떨어지는 중 포함)
      if (t.kind !== "bomb" && t.y < 1.2 && now >= t.pickableAt) {
        const b = this.bodies.find((b) => now >= b.stunnedUntil && Math.hypot(b.x - t.x, b.z - t.z) < PICKUP_RADIUS);
        if (b) {
          this.coins[b.id] += t.kind === "big" ? BIG_COIN_VALUE : 1;
          this.remove(t);
          continue;
        }
      }
      this.syncThing(t);
    }

    this.syncBodies();
  }

  private spawnFalling(progress: number) {
    const bombRatio = BOMB_RATIO_START + (BOMB_RATIO_END - BOMB_RATIO_START) * progress;
    const r = Math.random();
    const kind: Kind = r < bombRatio ? "bomb" : r < bombRatio + BIG_COIN_CHANCE ? "big" : "coin";
    // 원 안에 고르게
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * (ARENA_RADIUS - 0.6);
    // 폭탄은 가끔 사람을 노림
    let x = Math.sin(a) * d;
    let z = Math.cos(a) * d;
    if (kind === "bomb" && Math.random() < 0.35 && this.bodies.length) {
      const target = this.bodies[Math.floor(Math.random() * this.bodies.length)];
      x = target.x + (Math.random() - 0.5) * 1.5;
      z = target.z + (Math.random() - 0.5) * 1.5;
    }
    this.add({ kind, x, y: SPAWN_HEIGHT, z, vx: 0, vy: 0, vz: 0, landedAt: 0, pickableAt: 0 });
  }

  private explode(bomb: Thing) {
    const now = this.ctx.now();
    for (const b of this.bodies) {
      if (Math.hypot(b.x - bomb.x, b.z - bomb.z) > BLAST_RADIUS) continue;
      if (now < (this.invulnerableUntil[b.id] ?? 0)) continue;
      b.stunnedUntil = now + STUN_MS;
      this.invulnerableUntil[b.id] = now + INVULNERABLE_MS;
      // 밀려남
      const dx = b.x - bomb.x;
      const dz = b.z - bomb.z;
      const d = Math.hypot(dx, dz) || 1;
      b.vx = (dx / d) * 7;
      b.vz = (dz / d) * 7;
      // 코인 절반 흘리기 (최대 10개만 실제로 뿌리고 나머지는 사라짐)
      const lost = Math.floor(this.coins[b.id] / 2);
      this.coins[b.id] -= lost;
      for (let i = 0; i < Math.min(lost, 10); i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 2 + Math.random() * 3;
        this.add({
          kind: "coin",
          x: b.x,
          y: 1,
          z: b.z,
          vx: Math.sin(a) * sp,
          vy: 5 + Math.random() * 3,
          vz: Math.cos(a) * sp,
          landedAt: 0,
          pickableAt: now + DROPPED_PICKUP_DELAY,
        });
      }
    }
    this.remove(bomb);
  }

  private add(t: Omit<Thing, "id">) {
    const thing: Thing = { ...t, id: `i${this.seq++}` };
    this.things.set(thing.id, thing);
    const item = new Item();
    item.kind = thing.kind;
    this.ctx.state.items.set(thing.id, item);
    this.syncThing(thing);
  }

  private remove(t: Thing) {
    this.things.delete(t.id);
    this.ctx.state.items.delete(t.id);
  }

  private syncThing(t: Thing) {
    const item = this.ctx.state.items.get(t.id);
    if (!item) return;
    item.x = t.x;
    item.y = t.y;
    item.z = t.z;
  }

  private syncBodies() {
    const now = this.ctx.now();
    for (const b of this.bodies) {
      const p = this.player(b.id);
      p.x = b.x;
      p.z = b.z;
      p.rot = b.rot;
      p.stun = now < b.stunnedUntil;
      p.value = this.coins[b.id];
    }
  }

  botTick() {
    const now = this.ctx.now();
    for (const id of this.ctx.bots) {
      const b = this.bodies.find((x) => x.id === id);
      if (!b) continue;
      let tgt = this.botTargets[id];
      if (!tgt || now > tgt.until || !this.isCoinNear(tgt.x, tgt.z)) {
        // 가장 가까운 코인 (폭탄 그림자 근처는 피함)
        let best: Thing | null = null;
        let bestD = Infinity;
        for (const t of this.things.values()) {
          if (t.kind === "bomb" || t.y > 4) continue;
          const d = Math.hypot(t.x - b.x, t.z - b.z) - (t.kind === "big" ? 3 : 0);
          if (d < bestD && !this.bombNear(t.x, t.z)) {
            bestD = d;
            best = t;
          }
        }
        tgt = best ? { x: best.x, z: best.z, until: now + 1200 } : { x: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 6, until: now + 800 };
        this.botTargets[id] = tgt;
      }
      const dx = tgt.x - b.x;
      const dz = tgt.z - b.z;
      const d = Math.hypot(dx, dz);
      // 봇은 사람보다 조금 느리게
      const k = d > 0.2 ? 0.8 / d : 0;
      setInput(b, dx * k, dz * k);
    }
  }

  private isCoinNear(x: number, z: number) {
    for (const t of this.things.values()) if (t.kind !== "bomb" && Math.hypot(t.x - x, t.z - z) < 0.3) return true;
    return false;
  }

  private bombNear(x: number, z: number) {
    for (const t of this.things.values()) if (t.kind === "bomb" && t.y < 5 && Math.hypot(t.x - x, t.z - z) < BLAST_RADIUS) return true;
    return false;
  }

  result(): RoundResult {
    return { kind: "ffa", ranking: this.rankBy((id) => this.coins[id]) };
  }
}

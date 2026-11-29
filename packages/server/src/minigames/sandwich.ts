// 샌드위치 만들기 (2대2). 팀마다 레시피(아래에서 위 순서)가 있고, 바닥의 재료를 하나씩 들어
// 우리 팀 테이블로 옮겨 순서대로 쌓는다. 다음 순서가 아닌 재료를 가져가면 퇴짜(바닥 아무 데로 튕겨 나감).
// 돌진에 맞으면 들고 있던 재료를 떨어뜨림. 몸으로 길막 가능 (버티면 무거움).
// 먼저 다 쌓은 팀 승리. 시간이 끝나면 많이 쌓은 팀 승리.
import { ARENA_RADIUS, INGREDIENTS, PLAYER_RADIUS, SANDWICH, type SandwichData } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { pushApart } from "../core/bodies.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";
import { Item } from "../rooms/schema.ts";

const WALK_SPEED = 5;
/** 들고 있으면 조금 느림 */
const CARRY_SPEED = 4.2;
const RESPONSE = 10;
const SLIDE_FRICTION = 3.5;
const DASH_SPEED = 13;
const DASH_MS = 220;
const DASH_COOLDOWN_MS = 1200;
const HIT_KNOCK = 8;
const HIT_STUN_MS = 700;
/** 떨어뜨린 뒤 다시 줍기까지 (떨어뜨린 사람만) */
const REPICK_MS = 700;
const PICK_R = 0.75;
const R = PLAYER_RADIUS;
const WALL = ARENA_RADIUS - R;
const RECIPE_FILLINGS = 6;

interface Cook {
  id: string;
  team: 0 | 1;
  x: number;
  z: number;
  vx: number;
  vz: number;
  inX: number;
  inZ: number;
  rot: number;
  dashUntil: number;
  dashReadyAt: number;
  stunnedUntil: number;
  hitThisDash: Set<string>;
  carry: string | null;
  /** 이 시각 전엔 이 재료를 다시 못 주움 */
  noPick: { item: string; until: number } | null;
}

interface Ing {
  key: string;
  kind: string;
  x: number;
  z: number;
  /** 들고 있는 사람 */
  by: string | null;
}

export class Sandwich extends Minigame {
  readonly id = "sandwich";
  readonly mode = "2v2" as const;
  readonly durationMs = SANDWICH.durationMs;

  private c: Cook[] = [];
  private items: Ing[] = [];
  private recipes: [string[], string[]] = [[], []];
  private stacks: [number, number] = [0, 0];
  private winner: 0 | 1 | "draw" | null = null;
  private seq = 0;
  private endAt = 0;
  private bot: Record<string, { nextThink: number; tx: number; tz: number; dashAt: number }> = {};

  setup() {
    const teams = this.ctx.teams ?? [this.ctx.players.filter((_, i) => i % 2 === 0), this.ctx.players.filter((_, i) => i % 2 === 1)];
    this.c = [];
    teams.forEach((ids, t) => {
      ids.forEach((id, i) => {
        const side = t === 0 ? -1 : 1;
        this.c.push({
          id,
          team: t as 0 | 1,
          x: side * (SANDWICH.tableX - 1.4),
          z: (i - (ids.length - 1) / 2) * 1.3,
          vx: 0,
          vz: 0,
          inX: 0,
          inZ: 0,
          rot: side > 0 ? -Math.PI / 2 : Math.PI / 2,
          dashUntil: 0,
          dashReadyAt: 0,
          stunnedUntil: 0,
          hitThisDash: new Set(),
          carry: null,
          noPick: null,
        });
      });
    });
    // 레시피: 빵 + 속재료 6개(팀마다 다르게 섞음) + 빵
    const fillings = INGREDIENTS.map((i) => i.id).filter((id) => id !== "bread");
    for (const t of [0, 1] as const) {
      const pick = [...fillings].sort(() => Math.random() - 0.5).slice(0, RECIPE_FILLINGS);
      this.recipes[t] = ["bread", ...pick, "bread"];
    }
    this.items = [];
    this.refill();
    this.sync();
  }

  /** 다음에 필요한 재료 */
  private need(t: 0 | 1): string | null {
    return this.recipes[t][this.stacks[t]] ?? null;
  }

  private spot(): { x: number; z: number } {
    for (let tries = 0; tries < 30; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1 + Math.random() * (ARENA_RADIUS - 1.8);
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      // 테이블 근처는 피함
      if (Math.abs(Math.abs(x) - SANDWICH.tableX) < 1.6 && Math.abs(z) < 1.6) continue;
      if (this.items.some((it) => !it.by && Math.hypot(it.x - x, it.z - z) < 0.9)) continue;
      return { x, z };
    }
    return { x: 0, z: 0 };
  }

  private spawn(kind: string) {
    const p = this.spot();
    this.items.push({ key: `ing${this.seq++}`, kind, x: p.x, z: p.z, by: null });
  }

  /** 바닥 재료 채우기. 두 팀의 다음 재료는 바닥에 꼭 하나 이상 있게 */
  private refill() {
    for (const t of [0, 1] as const) {
      const need = this.need(t);
      if (need && !this.items.some((it) => it.kind === need)) this.spawn(need);
    }
    // 나머지는 두 팀 레시피에 남은 재료 위주 + 가끔 쓸모없는 재료
    while (this.items.length < SANDWICH.floorItems) {
      const left = [0, 1].flatMap((t) => this.recipes[t].slice(this.stacks[t]));
      const kind = Math.random() < 0.5 && left.length ? left[Math.floor(Math.random() * left.length)] : INGREDIENTS[Math.floor(Math.random() * INGREDIENTS.length)].id;
      this.spawn(kind);
    }
  }

  onInput(playerId: string, input: MinigameInput) {
    const f = this.c.find((x) => x.id === playerId);
    if (!f || this.winner !== null) return;
    if (input.type === "move") {
      const len = Math.hypot(input.x, input.z);
      const k = len > 1 ? 1 / len : 1;
      f.inX = input.x * k;
      f.inZ = input.z * k;
      return;
    }
    if (input.type !== "action" || input.kind !== "a") return;
    const now = this.ctx.now();
    if (now < f.stunnedUntil || now < f.dashReadyAt) return;
    let dx = f.inX;
    let dz = f.inZ;
    if (Math.hypot(dx, dz) < 0.2) {
      dx = Math.sin(f.rot);
      dz = Math.cos(f.rot);
    }
    const l = Math.hypot(dx, dz) || 1;
    f.vx = (dx / l) * DASH_SPEED;
    f.vz = (dz / l) * DASH_SPEED;
    f.rot = Math.atan2(dx, dz);
    f.dashUntil = now + DASH_MS;
    f.dashReadyAt = now + DASH_COOLDOWN_MS;
    f.hitThisDash.clear();
  }

  /** 들고 있던 재료를 그 자리 근처에 떨어뜨림 */
  private drop(f: Cook, now: number) {
    if (!f.carry) return;
    const it = this.items.find((x) => x.key === f.carry);
    f.carry = null;
    if (!it) return;
    it.by = null;
    const a = Math.random() * Math.PI * 2;
    it.x = f.x + Math.sin(a) * 0.9;
    it.z = f.z + Math.cos(a) * 0.9;
    const d = Math.hypot(it.x, it.z);
    if (d > WALL) {
      it.x *= WALL / d;
      it.z *= WALL / d;
    }
    f.noPick = { item: it.key, until: now + REPICK_MS };
  }

  tick(dtMs: number) {
    const now = this.ctx.now();
    const dt = dtMs / 1000;
    if (this.winner !== null) {
      this.sync();
      return;
    }

    for (const f of this.c) {
      const dashing = now < f.dashUntil;
      const stunned = now < f.stunnedUntil;
      if (dashing) {
        // 방향 고정
      } else if (stunned) {
        const k = Math.max(0, 1 - SLIDE_FRICTION * dt);
        f.vx *= k;
        f.vz *= k;
      } else {
        const speed = f.carry ? CARRY_SPEED : WALK_SPEED;
        const fast = Math.hypot(f.vx, f.vz) > speed + 0.5;
        const resp = Math.min(1, (fast ? 4 : RESPONSE) * dt);
        f.vx += (f.inX * speed - f.vx) * resp;
        f.vz += (f.inZ * speed - f.vz) * resp;
        if (Math.hypot(f.inX, f.inZ) > 0.2) f.rot = Math.atan2(f.inX, f.inZ);
      }
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      const d = Math.hypot(f.x, f.z);
      if (d > WALL) {
        f.x *= WALL / d;
        f.z *= WALL / d;
      }
      // 테이블은 못 지나감
      for (const t of [0, 1]) {
        const tx = (t === 0 ? -1 : 1) * SANDWICH.tableX;
        const dx = f.x - tx;
        const dz = f.z;
        const dd = Math.hypot(dx, dz) || 1e-4;
        const min = SANDWICH.tableR + R;
        if (dd < min) {
          f.x = tx + (dx / dd) * min;
          f.z = (dz / dd) * min;
        }
      }
    }

    // 몸끼리: 돌진에 맞으면 재료 떨어뜨림, 아니면 그냥 밀기(버티면 무거움 = 길막)
    for (let i = 0; i < this.c.length; i++) {
      for (let j = i + 1; j < this.c.length; j++) {
        const a = this.c[i];
        const b = this.c[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1e-4;
        if (dist < 2 * R + 0.1) {
          const nx = dx / dist;
          const nz = dz / dist;
          const aHit = now < a.dashUntil && !a.hitThisDash.has(b.id) && a.team !== b.team;
          const bHit = now < b.dashUntil && !b.hitThisDash.has(a.id) && a.team !== b.team;
          if (aHit && !bHit) this.dashHit(a, b, nx, nz, now);
          else if (bHit && !aHit) this.dashHit(b, a, -nx, -nz, now);
          else if (aHit && bHit) {
            // 정면 충돌: 둘 다 튕기고 둘 다 떨어뜨림
            this.dashHit(a, b, nx, nz, now);
            this.dashHit(b, a, -nx, -nz, now);
          }
        }
        pushApart(a, b);
      }
    }

    // 줍기와 쌓기
    for (const f of this.c) {
      if (now < f.stunnedUntil) continue;
      if (!f.carry) {
        const it = this.items
          .filter((x) => !x.by && !(f.noPick && f.noPick.item === x.key && now < f.noPick.until))
          .map((x) => ({ x, d: Math.hypot(x.x - f.x, x.z - f.z) }))
          .filter((o) => o.d < PICK_R)
          .sort((p, q) => p.d - q.d)[0]?.x;
        if (it) {
          it.by = f.id;
          f.carry = it.key;
          this.ctx.state.cue = `grab:${f.x.toFixed(1)}:${f.z.toFixed(1)}`;
          this.ctx.state.cueSeq++;
        }
      } else {
        const tx = (f.team === 0 ? -1 : 1) * SANDWICH.tableX;
        if (Math.hypot(f.x - tx, f.z) < SANDWICH.deliverR) {
          const it = this.items.find((x) => x.key === f.carry)!;
          f.carry = null;
          if (it.kind === this.need(f.team)) {
            this.stacks[f.team]++;
            this.items = this.items.filter((x) => x !== it);
            this.ctx.state.cue = `stack:${tx.toFixed(1)}:0`;
            this.ctx.state.cueSeq++;
            if (this.stacks[f.team] >= this.recipes[f.team].length) this.finish(f.team);
          } else {
            // 퇴짜: 바닥 아무 데로 튕겨 나감
            const p = this.spot();
            it.by = null;
            it.x = p.x;
            it.z = p.z;
            this.ctx.state.cue = `nope:${tx.toFixed(1)}:0`;
            this.ctx.state.cueSeq++;
          }
        }
      }
    }
    this.refill();
    this.sync();
  }

  private dashHit(att: Cook, vic: Cook, nx: number, nz: number, now: number) {
    att.hitThisDash.add(vic.id);
    att.dashUntil = 0;
    att.vx *= 0.2;
    att.vz *= 0.2;
    vic.vx = nx * HIT_KNOCK;
    vic.vz = nz * HIT_KNOCK;
    vic.stunnedUntil = now + HIT_STUN_MS;
    vic.dashUntil = 0;
    this.drop(vic, now);
    this.ctx.state.cue = `hit:${vic.x.toFixed(1)}:${vic.z.toFixed(1)}`;
    this.ctx.state.cueSeq++;
  }

  private finish(team: 0 | 1 | "draw") {
    this.winner = team;
    this.endAt = this.ctx.now();
    this.sync();
  }

  private sync() {
    const now = this.ctx.now();
    const carry: Record<string, string> = {};
    for (const f of this.c) {
      const p = this.player(f.id);
      p.x = f.x;
      p.y = 0;
      p.z = f.z;
      p.rot = f.rot;
      p.stun = now < f.stunnedUntil;
      p.flag = now < f.dashUntil ? "dash" : "";
      p.value = this.stacks[f.team];
      p.react = Math.max(0, Math.ceil((f.dashReadyAt - now) / 10));
      if (f.carry) {
        const it = this.items.find((x) => x.key === f.carry);
        if (it) carry[f.id] = it.kind;
      }
    }
    // 재료: 들고 있으면 머리 위
    const live = new Set<string>();
    for (const it of this.items) {
      live.add(it.key);
      const holder = it.by ? this.c.find((f) => f.id === it.by) : null;
      const x = holder ? holder.x : it.x;
      const z = holder ? holder.z : it.z;
      const y = holder ? 1.75 : 0.25;
      const cur = this.ctx.state.items.get(it.key);
      if (cur) {
        cur.x = x;
        cur.y = y;
        cur.z = z;
      } else {
        const item = new Item();
        item.kind = `ing:${it.kind}`;
        item.x = x;
        item.y = y;
        item.z = z;
        this.ctx.state.items.set(it.key, item);
      }
    }
    for (const k of [...this.ctx.state.items.keys()]) if (!live.has(k)) this.ctx.state.items.delete(k);
    const d: SandwichData = { recipes: this.recipes, stacks: this.stacks, carry };
    if (this.winner !== null) d.winner = this.winner;
    const json = JSON.stringify(d);
    if (json !== this.ctx.state.gameData) this.ctx.state.gameData = json;
  }

  isFinished() {
    // 완성 장면을 잠깐 보여 주고 끝
    return this.winner !== null && this.ctx.now() - this.endAt > 2000;
  }

  botTick() {
    const now = this.ctx.now();
    for (const id of this.ctx.bots) {
      const f = this.c.find((x) => x.id === id);
      if (!f) continue;
      const b = (this.bot[id] ??= { nextThink: 0, tx: 0, tz: 0, dashAt: 0 });
      if (now >= b.nextThink) {
        b.nextThink = now + 250 + Math.random() * 300;
        const need = this.need(f.team);
        const tableX = (f.team === 0 ? -1 : 1) * SANDWICH.tableX;
        const carrying = f.carry ? this.items.find((x) => x.key === f.carry) : null;
        if (carrying) {
          if (carrying.kind === need) {
            b.tx = tableX - Math.sign(tableX) * 1;
            b.tz = 0;
          } else {
            // 쓸모없는 걸 들었으면 상대 테이블 반대쪽 아무 데나 가서 버리기 대신 그냥 우리 테이블로 (퇴짜 맞고 튕겨 나감)
            b.tx = tableX - Math.sign(tableX) * 1;
            b.tz = 0;
          }
        } else {
          // 상대가 우리 재료를 들고 있거나 가까운 상대 운반자가 있으면 들이받기
          const enemyCarrier = this.c
            .filter((o) => o.team !== f.team && o.carry)
            .map((o) => ({ o, d: Math.hypot(o.x - f.x, o.z - f.z) }))
            .sort((p, q) => p.d - q.d)[0];
          const target = this.items
            .filter((x) => !x.by && x.kind === need)
            .map((x) => ({ x, d: Math.hypot(x.x - f.x, x.z - f.z) }))
            .sort((p, q) => p.d - q.d)[0];
          if (enemyCarrier && enemyCarrier.d < 2.5 && Math.random() < 0.6) {
            b.tx = enemyCarrier.o.x;
            b.tz = enemyCarrier.o.z;
            b.dashAt = now + 100;
          } else if (target) {
            b.tx = target.x.x;
            b.tz = target.x.z;
          } else {
            b.tx = (Math.random() - 0.5) * 6;
            b.tz = (Math.random() - 0.5) * 6;
          }
        }
      }
      const dx = b.tx - f.x;
      const dz = b.tz - f.z;
      const d = Math.hypot(dx, dz);
      const sp = d > 0.2 ? Math.min(1, d) * 0.85 : 0;
      this.onInput(id, { type: "move", x: (dx / (d || 1)) * sp, z: (dz / (d || 1)) * sp });
      if (b.dashAt && now >= b.dashAt && d < 1.8) {
        b.dashAt = 0;
        this.onInput(id, { type: "action", kind: "a" });
      }
    }
  }

  result(): RoundResult {
    const teams: [string[], string[]] = [
      this.c.filter((f) => f.team === 0).map((f) => f.id),
      this.c.filter((f) => f.team === 1).map((f) => f.id),
    ];
    let winner = this.winner;
    if (winner === null) winner = this.stacks[0] > this.stacks[1] ? 0 : this.stacks[1] > this.stacks[0] ? 1 : "draw";
    return { kind: "teams", teams, winner };
  }
}

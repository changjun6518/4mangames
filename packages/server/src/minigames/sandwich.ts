// 샌드위치 만들기 (2대2). 주방 맵: 왼쪽/오른쪽 벽에 팀 조리대, 가운데에 테이블 6개(못 지나감, 사이가 길목).
// 재료는 테이블 위에 놓여 있고, 집기 버튼으로 집고 다시 누르면 내려놓음(테이블 가까이면 테이블 위, 아니면 바닥).
// 들고 우리 팀 조리대에 닿으면 자동으로 쌓임. 순서가 틀린 재료는 퇴짜(아무 테이블로 돌아감).
// 돌진에 맞으면 들고 있던 재료를 바닥에 떨어뜨림. 몸으로 길막 가능(버티면 무거움).
// 먼저 다 쌓은 팀 승리. 시간이 끝나면 많이 쌓은 팀 승리.
import {
  INGREDIENTS,
  KITCHEN_STATIONS,
  KITCHEN_TABLES,
  PLAYER_RADIUS,
  SANDWICH,
  TABLE_SLOTS,
  boxDist,
  type Box,
  type SandwichData,
} from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { pushApart } from "../core/bodies.ts";
import { Item } from "../rooms/schema.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

const WALK_SPEED = 5;
/** 들고 있으면 조금 느림 */
const CARRY_SPEED = 4.3;
const RESPONSE = 10;
const SLIDE_FRICTION = 3.5;
const DASH_SPEED = 13;
const DASH_MS = 220;
const DASH_COOLDOWN_MS = 1200;
const HIT_KNOCK = 8;
const HIT_STUN_MS = 700;
/** 떨어뜨린 뒤 같은 재료를 다시 줍기까지 (떨어뜨린 사람만) */
const REPICK_MS = 700;
const R = PLAYER_RADIUS;
const RECIPE_FILLINGS = 6;
/** 조리대에 이만큼 가까이 가면 자동으로 쌓음 */
const DELIVER_GAP = 0.35;
const OBSTACLES: Box[] = [...KITCHEN_TABLES, ...KITCHEN_STATIONS];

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
  noPick: { item: string; until: number } | null;
}

interface Ing {
  key: string;
  kind: string;
  /** 테이블 위: 테이블 번호와 칸 (-1이면 바닥) */
  table: number;
  slot: number;
  x: number;
  z: number;
  /** 들고 있는 사람 */
  by: string | null;
}

/** 원(캐릭터)을 상자 밖으로 밀어냄 */
function pushOutOfBox(f: { x: number; z: number; vx: number; vz: number }, b: Box) {
  const cx = Math.max(b.x - b.hx, Math.min(f.x, b.x + b.hx));
  const cz = Math.max(b.z - b.hz, Math.min(f.z, b.z + b.hz));
  let dx = f.x - cx;
  let dz = f.z - cz;
  const d = Math.hypot(dx, dz);
  if (d >= R) return;
  if (d < 1e-4) {
    // 중심이 상자 안: 가장 가까운 면으로
    const ox = b.hx - Math.abs(f.x - b.x);
    const oz = b.hz - Math.abs(f.z - b.z);
    if (ox < oz) f.x = b.x + (Math.sign(f.x - b.x) || 1) * (b.hx + R);
    else f.z = b.z + (Math.sign(f.z - b.z) || 1) * (b.hz + R);
    return;
  }
  dx /= d;
  dz /= d;
  f.x = cx + dx * R;
  f.z = cz + dz * R;
  // 상자 쪽으로 가는 속도 없앰
  const vn = f.vx * dx + f.vz * dz;
  if (vn < 0) {
    f.vx -= vn * dx;
    f.vz -= vn * dz;
  }
}

// ---- 봇 길찾기용 격자 (0.5m 칸)
const CELL = 0.5;
const GW = Math.round((SANDWICH.halfW * 2) / CELL);
const GD = Math.round((SANDWICH.halfD * 2) / CELL);
const cellX = (i: number) => -SANDWICH.halfW + (i + 0.5) * CELL;
const cellZ = (j: number) => -SANDWICH.halfD + (j + 0.5) * CELL;
const BLOCKED: boolean[] = [];
for (let j = 0; j < GD; j++)
  for (let i = 0; i < GW; i++) {
    const x = cellX(i);
    const z = cellZ(j);
    const wall = Math.abs(x) > SANDWICH.halfW - R || Math.abs(z) > SANDWICH.halfD - R;
    BLOCKED.push(wall || OBSTACLES.some((b) => boxDist(b, x, z) < R + 0.05));
  }
function toCell(x: number, z: number) {
  const i = Math.max(0, Math.min(GW - 1, Math.floor((x + SANDWICH.halfW) / CELL)));
  const j = Math.max(0, Math.min(GD - 1, Math.floor((z + SANDWICH.halfD) / CELL)));
  return { i, j };
}
/** 막히지 않은 가장 가까운 칸 */
function freeCell(x: number, z: number) {
  const c = toCell(x, z);
  let best = c;
  let bd = Infinity;
  for (let dj = -3; dj <= 3; dj++)
    for (let di = -3; di <= 3; di++) {
      const i = c.i + di;
      const j = c.j + dj;
      if (i < 0 || j < 0 || i >= GW || j >= GD || BLOCKED[j * GW + i]) continue;
      const d = Math.hypot(cellX(i) - x, cellZ(j) - z);
      if (d < bd) {
        bd = d;
        best = { i, j };
      }
    }
  return best;
}
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
/** (x,z)에서 (tx,tz)로 가는 다음 지점 */
function nextWaypoint(x: number, z: number, tx: number, tz: number): { x: number; z: number } {
  const s = freeCell(x, z);
  const t = freeCell(tx, tz);
  const prev = new Int32Array(GW * GD).fill(-1);
  const start = s.j * GW + s.i;
  const goal = t.j * GW + t.i;
  if (start === goal) return { x: tx, z: tz };
  prev[start] = start;
  const q = [start];
  for (let h = 0; h < q.length && prev[goal] < 0; h++) {
    const c = q[h];
    const ci = c % GW;
    const cj = (c - ci) / GW;
    for (const [di, dj] of DIRS) {
      const ni = ci + di;
      const nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= GW || nj >= GD) continue;
      const n = nj * GW + ni;
      if (prev[n] >= 0 || BLOCKED[n]) continue;
      // 대각선은 양옆이 뚫려 있을 때만
      if (di && dj && (BLOCKED[cj * GW + ni] || BLOCKED[nj * GW + ci])) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (prev[goal] < 0) return { x: tx, z: tz };
  const path: number[] = [];
  for (let c = goal; c !== start; c = prev[c]) path.push(c);
  if (path.length <= 2) return { x: tx, z: tz };
  const c = path[path.length - 2];
  const ci = c % GW;
  return { x: cellX(ci), z: cellZ((c - ci) / GW) };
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
  private bot: Record<string, { nextThink: number; tx: number; tz: number; wx: number; wz: number; want: string | null; dashAt: number }> = {};

  setup() {
    const teams = this.ctx.teams ?? [this.ctx.players.filter((_, i) => i % 2 === 0), this.ctx.players.filter((_, i) => i % 2 === 1)];
    this.c = [];
    teams.forEach((ids, t) => {
      ids.forEach((id, i) => {
        const side = t === 0 ? -1 : 1;
        this.c.push({
          id,
          team: t as 0 | 1,
          x: side * 5,
          z: (i - (ids.length - 1) / 2) * 2.6,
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
    // 레시피: 빵 + 속재료(팀마다 다르게 섞음) + 빵
    const fillings = INGREDIENTS.map((i) => i.id).filter((id) => id !== "bread");
    for (const t of [0, 1] as const) {
      const pick = [...fillings].sort(() => Math.random() - 0.5).slice(0, RECIPE_FILLINGS);
      this.recipes[t] = ["bread", ...pick, "bread"];
    }
    this.items = [];
    this.refill();
    this.sync();
  }

  private need(t: 0 | 1): string | null {
    return this.recipes[t][this.stacks[t]] ?? null;
  }

  /** 비어 있는 테이블 칸 하나 (없으면 null) */
  private freeSlot(): { table: number; slot: number } | null {
    const free: { table: number; slot: number }[] = [];
    KITCHEN_TABLES.forEach((_, t) =>
      TABLE_SLOTS.forEach((_, s) => {
        if (!this.items.some((it) => !it.by && it.table === t && it.slot === s)) free.push({ table: t, slot: s });
      }),
    );
    return free.length ? free[Math.floor(Math.random() * free.length)] : null;
  }

  private placeOnTable(it: Ing, table: number, slot: number) {
    const b = KITCHEN_TABLES[table];
    it.table = table;
    it.slot = slot;
    it.by = null;
    it.x = b.x + TABLE_SLOTS[slot];
    it.z = b.z;
  }

  private spawn(kind: string): boolean {
    const s = this.freeSlot();
    if (!s) return false;
    const it: Ing = { key: `ing${this.seq++}`, kind, table: -1, slot: -1, x: 0, z: 0, by: null };
    this.placeOnTable(it, s.table, s.slot);
    this.items.push(it);
    return true;
  }

  /** 재료 채우기. 두 팀의 다음 재료는 맵 어딘가에 꼭 있게 */
  private refill() {
    for (const t of [0, 1] as const) {
      const need = this.need(t);
      if (need && !this.items.some((it) => it.kind === need)) this.spawn(need);
    }
    while (this.items.length < SANDWICH.totalItems) {
      const left = [0, 1].flatMap((t) => this.recipes[t].slice(this.stacks[t]));
      const kind =
        Math.random() < 0.55 && left.length ? left[Math.floor(Math.random() * left.length)] : INGREDIENTS[Math.floor(Math.random() * INGREDIENTS.length)].id;
      if (!this.spawn(kind)) break;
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
    if (input.type !== "action") return;
    const now = this.ctx.now();
    if (now < f.stunnedUntil) return;
    if (input.kind === "b") {
      this.pickOrPut(f, now);
      return;
    }
    if (now < f.dashReadyAt) return;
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

  /** 집기 버튼: 빈손이면 가까운 재료 집기, 들고 있으면 내려놓기 */
  private pickOrPut(f: Cook, now: number) {
    if (!f.carry) {
      const it = this.items
        .filter((x) => !x.by && !(f.noPick && f.noPick.item === x.key && now < f.noPick.until))
        .map((x) => ({ x, d: Math.hypot(x.x - f.x, x.z - f.z) }))
        .filter((o) => o.d < SANDWICH.reach)
        .sort((p, q) => p.d - q.d)[0]?.x;
      if (!it) return;
      it.by = f.id;
      it.table = -1;
      it.slot = -1;
      f.carry = it.key;
      this.cue("grab", f.x, f.z);
      return;
    }
    const it = this.items.find((x) => x.key === f.carry);
    f.carry = null;
    if (!it) return;
    // 가까운 테이블에 빈 칸이 있으면 테이블 위에, 아니면 바닥에
    let best: { table: number; slot: number; d: number } | null = null;
    for (let t = 0; t < KITCHEN_TABLES.length; t++) {
      const b = KITCHEN_TABLES[t];
      for (let s = 0; s < TABLE_SLOTS.length; s++) {
        if (this.items.some((o) => o !== it && !o.by && o.table === t && o.slot === s)) continue;
        const d = Math.hypot(b.x + TABLE_SLOTS[s] - f.x, b.z - f.z);
        if (d < SANDWICH.reach && (!best || d < best.d)) best = { table: t, slot: s, d };
      }
    }
    if (best) this.placeOnTable(it, best.table, best.slot);
    else this.dropOnFloor(it, f, 0.7);
    f.noPick = { item: it.key, until: now + 250 };
    this.cue("put", it.x, it.z);
  }

  /** 바닥에 내려놓기 (앞쪽, 막힌 곳이면 발밑) */
  private dropOnFloor(it: Ing, f: Cook, ahead: number) {
    it.by = null;
    it.table = -1;
    it.slot = -1;
    let x = f.x + Math.sin(f.rot) * ahead;
    let z = f.z + Math.cos(f.rot) * ahead;
    if (OBSTACLES.some((b) => boxDist(b, x, z) < 0.2) || Math.abs(x) > SANDWICH.halfW - 0.4 || Math.abs(z) > SANDWICH.halfD - 0.4) {
      x = f.x;
      z = f.z;
    }
    it.x = x;
    it.z = z;
  }

  private cue(kind: string, x: number, z: number) {
    this.ctx.state.cue = `${kind}:${x.toFixed(1)}:${z.toFixed(1)}`;
    this.ctx.state.cueSeq++;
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
      this.confine(f);
    }

    // 몸끼리: 돌진에 맞으면 재료 떨어뜨림, 아니면 그냥 밀기(버티면 무거움 = 길막)
    for (let i = 0; i < this.c.length; i++) {
      for (let j = i + 1; j < this.c.length; j++) {
        const a = this.c[i];
        const b = this.c[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1e-4;
        if (dist < 2 * R + 0.1 && a.team !== b.team) {
          const nx = dx / dist;
          const nz = dz / dist;
          const aHit = now < a.dashUntil && !a.hitThisDash.has(b.id);
          const bHit = now < b.dashUntil && !b.hitThisDash.has(a.id);
          if (aHit) this.dashHit(a, b, nx, nz, now);
          if (bHit) this.dashHit(b, a, -nx, -nz, now);
        }
        pushApart(a, b);
      }
    }
    for (const f of this.c) this.confine(f);

    // 조리대에 닿으면 쌓기
    for (const f of this.c) {
      if (!f.carry) continue;
      const st = KITCHEN_STATIONS[f.team];
      if (boxDist(st, f.x, f.z) > R + DELIVER_GAP) continue;
      const it = this.items.find((x) => x.key === f.carry)!;
      f.carry = null;
      if (it.kind === this.need(f.team)) {
        this.stacks[f.team]++;
        this.items = this.items.filter((x) => x !== it);
        this.cue("stack", st.x, st.z);
        if (this.stacks[f.team] >= this.recipes[f.team].length) this.finish(f.team);
      } else {
        // 퇴짜: 아무 테이블 빈 칸으로 돌아감
        const s = this.freeSlot();
        if (s) this.placeOnTable(it, s.table, s.slot);
        else this.dropOnFloor(it, f, -1);
        this.cue("nope", st.x, st.z);
      }
    }
    this.refill();
    this.sync();
  }

  /** 벽과 테이블 밖으로 */
  private confine(f: Cook) {
    const mx = SANDWICH.halfW - R;
    const mz = SANDWICH.halfD - R;
    if (Math.abs(f.x) > mx) {
      f.x = Math.sign(f.x) * mx;
      f.vx = 0;
    }
    if (Math.abs(f.z) > mz) {
      f.z = Math.sign(f.z) * mz;
      f.vz = 0;
    }
    for (const b of OBSTACLES) pushOutOfBox(f, b);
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
    if (vic.carry) {
      const it = this.items.find((x) => x.key === vic.carry);
      vic.carry = null;
      if (it) {
        this.dropOnFloor(it, vic, 0);
        vic.noPick = { item: it.key, until: now + REPICK_MS };
      }
    }
    this.cue("hit", vic.x, vic.z);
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
    const live = new Set<string>();
    for (const it of this.items) {
      live.add(it.key);
      const holder = it.by ? this.c.find((f) => f.id === it.by) : null;
      const x = holder ? holder.x : it.x;
      const z = holder ? holder.z : it.z;
      const y = holder ? 1.75 : it.table >= 0 ? SANDWICH.tableH + 0.08 : 0.12;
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
    return this.winner !== null && this.ctx.now() - this.endAt > 2000;
  }

  botTick() {
    const now = this.ctx.now();
    for (const id of this.ctx.bots) {
      const f = this.c.find((x) => x.id === id);
      if (!f) continue;
      const b = (this.bot[id] ??= { nextThink: 0, tx: 0, tz: 0, wx: f.x, wz: f.z, want: null, dashAt: 0 });
      if (now >= b.nextThink) {
        b.nextThink = now + 200 + Math.random() * 250;
        const need = this.need(f.team);
        const st = KITCHEN_STATIONS[f.team];
        b.want = null;
        if (f.carry) {
          // 들고 있으면 조리대로 (틀린 재료여도 그냥 가져감 → 퇴짜)
          b.tx = st.x - Math.sign(st.x) * (st.hx + 0.6);
          b.tz = st.z;
        } else {
          const enemyCarrier = this.c
            .filter((o) => o.team !== f.team && o.carry)
            .map((o) => ({ o, d: Math.hypot(o.x - f.x, o.z - f.z) }))
            .sort((p, q) => p.d - q.d)[0];
          const target = this.items
            .filter((x) => !x.by && x.kind === need)
            .map((x) => ({ x, d: Math.hypot(x.x - f.x, x.z - f.z) }))
            .sort((p, q) => p.d - q.d)[0];
          if (enemyCarrier && enemyCarrier.d < 2.2 && Math.random() < 0.5) {
            b.tx = enemyCarrier.o.x;
            b.tz = enemyCarrier.o.z;
            b.dashAt = now + 80;
          } else if (target) {
            b.want = target.x.key;
            // 테이블 위 재료면 테이블 앞쪽(가까운 면)에 서기
            if (target.x.table >= 0) {
              const t = KITCHEN_TABLES[target.x.table];
              const side = f.z < t.z ? -1 : 1;
              b.tx = target.x.x;
              b.tz = t.z + side * (t.hz + R + 0.15);
            } else {
              b.tx = target.x.x;
              b.tz = target.x.z;
            }
          } else {
            b.tx = (Math.random() - 0.5) * 8;
            b.tz = (Math.random() - 0.5) * 6;
          }
        }
        const w = nextWaypoint(f.x, f.z, b.tx, b.tz);
        b.wx = w.x;
        b.wz = w.z;
      }
      // 집을 수 있으면 집기
      if (!f.carry && b.want) {
        const it = this.items.find((x) => x.key === b.want && !x.by);
        if (it && Math.hypot(it.x - f.x, it.z - f.z) < SANDWICH.reach - 0.1) {
          this.onInput(id, { type: "action", kind: "b" });
          b.want = null;
          b.nextThink = now;
        }
      }
      const dx = b.wx - f.x;
      const dz = b.wz - f.z;
      const d = Math.hypot(dx, dz);
      const sp = d > 0.15 ? Math.min(1, d * 1.5) * 0.85 : 0;
      this.onInput(id, { type: "move", x: (dx / (d || 1)) * sp, z: (dz / (d || 1)) * sp });
      if (b.dashAt && now >= b.dashAt) {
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

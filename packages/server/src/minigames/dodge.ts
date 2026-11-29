// 굴러온다! (개인전). 앞쪽 하늘에서 바위, 통나무, 구멍 뚫린 벽이 떨어져 플레이어 쪽으로 굴러옴.
// 바닥은 뒤로 계속 흐르고(점점 빨라짐), 뒤쪽에는 레이저 톱날 줄이 있어서 닿으면 바로 탈락.
// 그래서 계속 앞으로 달려야 하고, 장애물에 맞아 뒤로 밀리면 위험.
// 바위는 옆으로 피하고, 통나무는 점프로 넘고, 벽은 틈으로 빠져나가야 함.
// 맞으면 뒤로 튕겨 나가고, 바닥 밖으로 떨어지면 탈락. 마지막까지 남은 사람이 1등, 나머지는 오래 버틴 순.
import { DODGE, PLAYER_RADIUS, conveyorSpeed } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { splitByMass } from "../core/bodies.ts";
import { Item } from "../rooms/schema.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

// ---- 튜닝 값
const DURATION_MS = 60000;
const RUN_SPEED = 5.8;
const RESPONSE = 12;
const AIR_RESPONSE = 5;
const JUMP_V = 7.8;
const GRAVITY = 24;
const JUMP_BUFFER_MS = 160;
/** 장애물 굴러오는 속도: 시작 → 끝 */
const ROLL_START = 3.6;
const ROLL_END = 8;
/** 생성 간격(ms): 시작 → 끝 */
const SPAWN_START = 1700;
const SPAWN_END = 650;
const BOULDER_KNOCK = 6.5;
const LOG_KNOCK = 5;
const STUN_MS = 500;
const OUT_Y = -5;
/** 떨어지는 동안은 천천히 (물에 닿을 때까지 약 2초 보이게). 물(y=-5)에 닿는 순간 탈락 */
const FALL_GRAVITY = 2.4;

const R = PLAYER_RADIUS;
const HW = DODGE.width / 2;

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
  jumpUntil: number;
  stunnedUntil: number;
  hitCooldown: number;
  falling: boolean;
  out: boolean;
  outAt: number;
  sawed: boolean;
}

interface Obstacle {
  id: string;
  type: "boulder" | "log" | "wall";
  /** 통나무 길이 또는 벽 틈의 x 위치 */
  param: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  landed: boolean;
}

export class Dodge extends Minigame {
  readonly id = "dodge";
  readonly mode = "ffa" as const;
  readonly durationMs = DURATION_MS;

  private r: Runner[] = [];
  private obs: Obstacle[] = [];
  private t0 = 0;
  private nextSpawn = 0;
  private seq = 0;
  private lastType = "";

  setup() {
    const n = this.ctx.players.length;
    this.r = this.ctx.players.map((id, i) => ({
      id,
      x: (i - (n - 1) / 2) * 1.8,
      y: 0,
      z: -0.5,
      vx: 0,
      vy: 0,
      vz: 0,
      inX: 0,
      inZ: 0,
      rot: Math.PI,
      grounded: true,
      jumpUntil: 0,
      stunnedUntil: 0,
      hitCooldown: 0,
      falling: false,
      out: false,
      outAt: 0,
      sawed: false,
    }));
    this.sync();
  }

  start() {
    this.t0 = this.ctx.now();
    this.ctx.state.gameT0 = this.t0;
    this.nextSpawn = this.t0 + 1200;
  }

  onInput(playerId: string, input: MinigameInput) {
    const r = this.r.find((x) => x.id === playerId);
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

  private progress(now: number) {
    return Math.min(1, (now - this.t0) / 45000);
  }

  private rollSpeed(now: number) {
    return ROLL_START + (ROLL_END - ROLL_START) * this.progress(now);
  }

  private spawn(now: number) {
    const p = this.progress(now);
    // 처음엔 바위 위주, 갈수록 통나무와 벽이 섞임. 같은 종류 연속은 덜 나오게
    const roll = Math.random();
    let type: Obstacle["type"] = roll < 0.5 - p * 0.15 ? "boulder" : roll < 0.8 ? "log" : "wall";
    if (type === this.lastType && type !== "boulder" && Math.random() < 0.6) type = "boulder";
    this.lastType = type;
    let x = 0;
    let param = 0;
    if (type === "boulder") {
      x = (Math.random() * 2 - 1) * (HW - DODGE.boulderR);
    } else if (type === "log") {
      param = 4 + Math.random() * (DODGE.width - 4);
      x = (Math.random() * 2 - 1) * (HW - param / 2);
    } else {
      param = (Math.random() * 2 - 1) * (HW - DODGE.gapW / 2 - 0.3);
    }
    const o: Obstacle = { id: `o${this.seq++}`, type, param, x, y: DODGE.dropHeight, z: DODGE.dropZ, vy: 0, landed: false };
    this.obs.push(o);
    const item = new Item();
    item.kind = type === "boulder" ? "boulder" : `${type}:${param.toFixed(2)}`;
    this.ctx.state.items.set(o.id, item);
    // 바위는 가끔 두 개 동시에
    if (type === "boulder" && p > 0.3 && Math.random() < 0.4) {
      const o2: Obstacle = { ...o, id: `o${this.seq++}`, x: -o.x + (Math.random() - 0.5) };
      this.obs.push(o2);
      const it2 = new Item();
      it2.kind = "boulder";
      this.ctx.state.items.set(o2.id, it2);
    }
  }

  tick(dtMs: number) {
    const now = this.ctx.now();
    const dt = dtMs / 1000;

    if (now >= this.nextSpawn) {
      this.spawn(now);
      const p = this.progress(now);
      this.nextSpawn = now + SPAWN_START + (SPAWN_END - SPAWN_START) * p + (Math.random() - 0.5) * 300;
    }

    // 장애물: 떨어진 뒤 굴러옴
    const speed = this.rollSpeed(now);
    for (const o of this.obs) {
      if (!o.landed) {
        o.vy -= 30 * dt;
        o.y += o.vy * dt;
        const rest = o.type === "boulder" ? DODGE.boulderR : o.type === "log" ? DODGE.logR : 0;
        if (o.y <= rest) {
          o.y = rest;
          o.landed = true;
          this.event("thud", o.x, o.z);
        }
      } else {
        o.z += speed * dt * (o.type === "wall" ? 0.8 : 1);
      }
    }
    // 톱날에 닿은 장애물은 박살
    for (const o of this.obs.filter((o) => o.z > DODGE.sawZ - (o.type === "boulder" ? DODGE.boulderR : 0.3))) {
      this.ctx.state.items.delete(o.id);
      this.event("smash", o.type === "wall" ? o.param : o.x, DODGE.sawZ);
    }
    this.obs = this.obs.filter((o) => o.z <= DODGE.sawZ - (o.type === "boulder" ? DODGE.boulderR : 0.3));
    const conv = conveyorSpeed((now - this.t0) / 1000);

    for (const r of this.r) {
      if (r.out) continue;
      const stunned = now < r.stunnedUntil;
      if (!r.falling) {
        const resp = Math.min(1, (r.grounded ? RESPONSE : AIR_RESPONSE) * dt);
        if (!stunned) {
          r.vx += (r.inX * RUN_SPEED - r.vx) * resp;
          r.vz += (r.inZ * RUN_SPEED - r.vz) * resp;
          if (Math.hypot(r.inX, r.inZ) > 0.2) r.rot = Math.atan2(r.inX, r.inZ);
        } else {
          const k = Math.max(0, 1 - 2.5 * dt);
          r.vx *= k;
          r.vz *= k;
        }
        if (now < r.jumpUntil && r.grounded && !stunned) {
          r.vy = JUMP_V;
          r.grounded = false;
          r.jumpUntil = 0;
        }
      }
      r.x += r.vx * dt;
      r.z += r.vz * dt;
      // 앞쪽 끝은 문(벽)이 있어서 못 넘어감
      if (r.z < DODGE.front + R) {
        r.z = DODGE.front + R;
        if (r.vz < 0) r.vz = 0;
      }
      // 흐르는 바닥이 뒤로 끌고 감 (공중에서도 조금)
      if (!r.falling) r.z += conv * dt * (r.grounded ? 1 : 0.7);
      r.vy -= (r.falling ? FALL_GRAVITY : GRAVITY) * dt;
      r.y += r.vy * dt;
      const onField = Math.abs(r.x) <= HW + R * 0.3 && r.z >= DODGE.front - R * 0.3 && r.z <= DODGE.back + R * 0.3;
      if (!r.falling && onField && r.y <= 0 && r.y > -0.6) {
        r.y = 0;
        r.vy = 0;
        r.grounded = true;
      } else {
        r.grounded = false;
        if (r.y < -0.6) r.falling = true;
      }
      if (!r.falling) this.collide(r, now);
      // 레이저 톱날: 닿으면 바로 탈락 (높이 점프로도 못 넘음)
      if (!r.falling && r.z > DODGE.sawZ - R * 0.7) {
        r.out = true;
        r.sawed = true;
        r.outAt = now - this.t0;
        r.vx = 0;
        r.vz = 0;
        this.event("saw", r.x, r.z);
        continue;
      }
      if (r.y < OUT_Y) {
        r.out = true;
        r.outAt = now - this.t0;
      }
    }
    this.separate();
    this.sync();
  }

  private collide(r: Runner, now: number) {
    for (const o of this.obs) {
      if (!o.landed && o.y > 2) continue;
      if (o.type === "boulder") {
        if (r.y > DODGE.boulderR * 1.6) continue;
        const dx = r.x - o.x;
        const dz = r.z - o.z;
        const d = Math.hypot(dx, dz) || 1e-4;
        if (d < DODGE.boulderR + R && now >= r.hitCooldown) {
          // 뒤쪽(+z)으로 크게, 옆으로는 맞은 방향으로
          const nx = dx / d;
          const nz = Math.max(0.5, dz / d);
          const l = Math.hypot(nx, nz);
          this.knock(r, nx / l, nz / l, BOULDER_KNOCK, now);
          this.event("hit", r.x, r.z);
        }
      } else if (o.type === "log") {
        if (r.y > DODGE.logR * 2 + 0.1) continue;
        if (Math.abs(r.x - o.x) > o.param / 2 + R * 0.5) continue;
        if (Math.abs(r.z - o.z) < DODGE.logR + R && now >= r.hitCooldown) {
          this.knock(r, (Math.random() - 0.5) * 0.3, 1, LOG_KNOCK, now);
          this.event("hit", r.x, r.z);
        }
      } else {
        // 벽: 틈이 아니면 같이 밀려감 (기절 없음, 대신 바닥 끝으로 밀려 떨어질 수 있음)
        if (r.y > DODGE.wallH) continue;
        const inGap = Math.abs(r.x - o.param) < DODGE.gapW / 2 - R * 0.6;
        if (inGap) continue;
        const front = o.z - DODGE.wallD / 2;
        const back = o.z + DODGE.wallD / 2;
        if (r.z > front - R && r.z < back + R) {
          // 벽 뒤쪽(+z)으로 밀어냄
          r.z = back + R;
          if (r.vz < this.rollSpeed(now) * 0.8) r.vz = this.rollSpeed(now) * 0.8;
        }
      }
    }
  }

  private knock(r: Runner, nx: number, nz: number, speed: number, now: number) {
    r.vx = nx * speed;
    r.vz = nz * speed;
    r.vy = 4;
    r.grounded = false;
    r.stunnedUntil = now + STUN_MS;
    r.hitCooldown = now + 600;
  }

  private separate() {
    const live = this.r.filter((r) => !r.out && !r.falling);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        if (Math.abs(a.y - b.y) > 1) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1e-4;
        const overlap = 2 * R - dist;
        if (overlap <= 0) continue;
        const nx = dx / dist;
        const nz = dz / dist;
        // 버티는 사람은 무거워서 잘 안 밀림 (길막)
        const [ka, kb] = splitByMass(a, b);
        a.x -= nx * overlap * ka;
        a.z -= nz * overlap * ka;
        b.x += nx * overlap * kb;
        b.z += nz * overlap * kb;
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

  private event(kind: string, x: number, z: number) {
    this.ctx.state.cue = `${kind}:${x.toFixed(2)}:${z.toFixed(2)}`;
    this.ctx.state.cueSeq++;
  }

  private sync() {
    const now = this.ctx.now();
    for (const r of this.r) {
      const p = this.player(r.id);
      p.x = r.x;
      p.y = r.y;
      p.z = r.z;
      p.rot = r.rot;
      p.stun = now < r.stunnedUntil;
      p.flag = r.sawed ? "sawed" : r.out ? "fell" : r.falling ? "falling" : "";
      p.value = Math.floor((r.out ? r.outAt : now - this.t0) / 1000);
    }
    for (const o of this.obs) {
      const it = this.ctx.state.items.get(o.id);
      if (!it) continue;
      it.x = o.x;
      it.y = o.y;
      it.z = o.z;
    }
  }

  isFinished() {
    const alive = this.r.filter((r) => !r.out && !r.falling).length;
    const stillFalling = this.r.some((r) => r.falling && !r.out);
    return this.settled((this.r.length > 1 ? alive <= 1 : alive === 0) && !stillFalling);
  }

  botTick() {
    const now = this.ctx.now();
    for (const id of this.ctx.bots) {
      const me = this.r.find((x) => x.id === id);
      if (!me || me.out || me.falling) continue;
      // 위험도: 각 x 위치에서 곧 닿을 장애물
      const danger = (x: number) => {
        let d = 0;
        for (const o of this.obs) {
          const ahead = me.z - o.z;
          if (ahead < -0.5 || ahead > 4.5) continue;
          if (o.type === "boulder" && Math.abs(x - o.x) < DODGE.boulderR + R + 0.3) d += 3;
          if (o.type === "wall" && Math.abs(x - o.param) > DODGE.gapW / 2 - 0.5) d += 4;
        }
        return d + Math.abs(x) * 0.15;
      };
      let bestX = me.x;
      let best = danger(me.x) - 0.5;
      for (let x = -HW + 0.8; x <= HW - 0.8; x += 0.6) {
        const d = danger(x) + Math.abs(x - me.x) * 0.08;
        if (d < best) {
          best = d;
          bestX = x;
        }
      }
      // 흐르는 바닥을 거슬러 가운데쯤 유지 (톱날 가까우면 전력 질주)
      const wantZ = me.z > DODGE.sawZ - 2.5 ? -1 : me.z > -0.5 ? -0.75 : me.z < -3.5 ? 0 : -0.45;
      const mx = Math.max(-1, Math.min(1, (bestX - me.x) * 1.6));
      this.onInput(id, { type: "move", x: mx, z: wantZ });
      // 통나무가 가까우면 점프 (가끔 늦음)
      for (const o of this.obs) {
        if (o.type !== "log" || !o.landed) continue;
        const ahead = me.z - o.z;
        if (ahead > 0.5 && ahead < 1.3 && Math.abs(me.x - o.x) < o.param / 2 + 0.5 && Math.random() < 0.5) {
          this.onInput(id, { type: "action", kind: "a" });
        }
      }
    }
  }

  result(): RoundResult {
    return {
      kind: "ffa",
      ranking: this.rankBy((id) => {
        const r = this.r.find((x) => x.id === id)!;
        return r.out || r.falling ? r.outAt || this.ctx.now() - this.t0 : 1e9;
      }),
    };
  }
}

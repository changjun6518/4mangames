// 밀어내기 아레나 (개인전). 돌진으로 밀어 떨어뜨리고, 방어로 막거나 되받아친다.
// 바닥은 시간이 갈수록 가장자리부터 무너져 좁아짐. 마지막까지 남은 사람이 1등, 나머지는 늦게 떨어진 순.
//
// 가위바위보 구조:
//  - 돌진은 가만히 있거나 걷는 상대를 크게 날려 보냄
//  - 방어는 돌진을 막고, 정면에서 막으면 돌진한 쪽을 튕겨 냄 (되받아치기)
//  - 방어 중에는 느리고 쿨타임이 있어서, 방어만 하면 바닥이 줄어들 때 위험
import { PLAYER_RADIUS, sumoRadius } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { splitByMass } from "../core/bodies.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

// ---- 튜닝 값
const DURATION_MS = 60000;
const WALK_SPEED = 5;
const BLOCK_WALK_SPEED = 1.4;
const RESPONSE = 10;
/** 밀려날 때 미끄러짐 (작을수록 오래 미끄러짐) */
const SLIDE_FRICTION = 3.2;
const DASH_SPEED = 14;
const DASH_MS = 220;
const DASH_COOLDOWN_MS = 1100;
const BLOCK_MS = 650;
const BLOCK_COOLDOWN_MS = 1300;
/** 돌진에 맞은 쪽이 날아가는 속도 */
const HIT_KNOCK = 9.5;
/** 방어 중에 옆/뒤로 맞으면 */
const BLOCKED_SIDE_KNOCK = 4.5;
/** 정면 방어 성공 시 돌진한 쪽이 튕겨 나가는 속도 */
const PARRY_KNOCK = 9;
const HIT_STUN_MS = 380;
const PARRY_STUN_MS = 650;
/** 돌진끼리 정면 충돌 */
const CLASH_KNOCK = 7;
const GRAVITY = 26;
const OUT_Y = -5;
/** 떨어지는 동안은 천천히 (물에 닿을 때까지 약 2초 보이게). 물(y=-5)에 닿는 순간 탈락 */
const FALL_GRAVITY = 2.4;

const R = PLAYER_RADIUS;

interface Fighter {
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
  blockUntil: number;
  blockReadyAt: number;
  stunnedUntil: number;
  /** 이번 돌진에서 이미 맞힌 상대 */
  hitThisDash: Set<string>;
  /** 쿨타임/기절 중에 누른 버튼 (0.3초 안에 가능해지면 실행) */
  queued: { kind: "a" | "b"; at: number } | null;
  falling: boolean;
  out: boolean;
  outAt: number;
  /** 밀려나기 직전에 마지막으로 민 사람 (점수 표시용) */
  lastHitBy: string;
  kos: number;
  /** 직전 틱에 돌진 중이었는지 (돌진이 끝나는 순간 감속) */
  wasDashing: boolean;
}

export class Sumo extends Minigame {
  readonly id = "sumo";
  readonly mode = "ffa" as const;
  readonly durationMs = DURATION_MS;

  private f: Fighter[] = [];
  private t0 = 0;
  private bot: Record<string, { nextThink: number; target: string; wantDashAt: number }> = {};

  setup() {
    const n = this.ctx.players.length;
    this.f = this.ctx.players.map((id, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 4;
      const x = Math.sin(a) * 3.6;
      const z = Math.cos(a) * 3.6;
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
        blockUntil: 0,
        blockReadyAt: 0,
        stunnedUntil: 0,
        hitThisDash: new Set(),
        queued: null,
        falling: false,
        out: false,
        outAt: 0,
        lastHitBy: "",
        kos: 0,
        wasDashing: false,
      };
    });
    this.sync();
  }

  start() {
    this.t0 = this.ctx.now();
    this.ctx.state.gameT0 = this.t0;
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
      // 조이스틱 방향으로, 안 누르고 있으면 바라보는 방향으로 돌진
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
    const t = (now - this.t0) / 1000;
    const dt = dtMs / 1000;
    const radius = sumoRadius(t);

    for (const f of this.f) {
      if (f.out) continue;
      const dashing = now < f.dashUntil;
      const blocking = now < f.blockUntil;
      const stunned = now < f.stunnedUntil;

      if (f.falling) {
        f.vy -= FALL_GRAVITY * dt;
        f.y += f.vy * dt;
        f.x += f.vx * dt * 0.5;
        f.z += f.vz * dt * 0.5;
        if (f.y < OUT_Y) {
          f.out = true;
          f.outAt = now - this.t0;
          const killer = this.f.find((x) => x.id === f.lastHitBy);
          if (killer && !killer.out) killer.kos++;
        }
        continue;
      }

      if (!dashing && f.wasDashing && !stunned) {
        // 돌진이 끝나면 걷는 속도로 확 줄임 (안 그러면 그대로 미끄러져 떨어짐)
        const sp = Math.hypot(f.vx, f.vz);
        if (sp > WALK_SPEED * 0.6) {
          const k = (WALK_SPEED * 0.6) / sp;
          f.vx *= k;
          f.vz *= k;
        }
      }
      f.wasDashing = dashing;
      if (dashing) {
        // 돌진 중엔 방향 고정
      } else if (stunned) {
        const k = Math.max(0, 1 - SLIDE_FRICTION * dt);
        f.vx *= k;
        f.vz *= k;
      } else {
        const speed = blocking ? BLOCK_WALK_SPEED : WALK_SPEED;
        const wantX = f.inX * speed;
        const wantZ = f.inZ * speed;
        // 밀려나는 중(속도가 걷기보다 빠름)이면 천천히만 제어 가능
        const fast = Math.hypot(f.vx, f.vz) > WALK_SPEED + 0.5;
        const resp = Math.min(1, (fast ? 2.5 : RESPONSE) * dt);
        f.vx += (wantX - f.vx) * resp;
        f.vz += (wantZ - f.vz) * resp;
        if (!blocking && Math.hypot(f.inX, f.inZ) > 0.2) f.rot = Math.atan2(f.inX, f.inZ);
      }
      f.x += f.vx * dt;
      f.z += f.vz * dt;

      // 바닥 밖이면 떨어짐
      if (Math.hypot(f.x, f.z) > radius + R * 0.2) {
        f.falling = true;
        f.vy = 1.5;
        f.blockUntil = 0;
        f.dashUntil = 0;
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
        // 겹침 풀기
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
          // 정면 충돌: 둘 다 튕김
          this.knock(a, -nx, -nz, CLASH_KNOCK, HIT_STUN_MS, now, b.id);
          this.knock(b, nx, nz, CLASH_KNOCK, HIT_STUN_MS, now, a.id);
          a.hitThisDash.add(b.id);
          b.hitThisDash.add(a.id);
          this.event("clash", (a.x + b.x) / 2, (a.z + b.z) / 2);
        } else if (aDash) {
          this.dashHit(a, b, nx, nz, now);
        } else if (bDash) {
          this.dashHit(b, a, -nx, -nz, now);
        } else {
          // 그냥 부딪힘: 살짝 튕김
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

  /** attacker가 돌진으로 victim에 닿음. (nx, nz) = attacker → victim 방향 */
  private dashHit(attacker: Fighter, victim: Fighter, nx: number, nz: number, now: number) {
    attacker.hitThisDash.add(victim.id);
    const blocking = now < victim.blockUntil;
    // 막는 쪽이 공격자를 바라보고 있는지 (정면 방어)
    const facing = Math.sin(victim.rot) * -nx + Math.cos(victim.rot) * -nz;
    // 방어 중이면 거의 모든 방향에서 되받아치기 (바로 뒤만 아님). 막는 순간 공격자 쪽으로 몸을 돌림
    if (blocking) victim.rot = Math.atan2(-nx, -nz);
    if (blocking && facing > -0.6) {
      // 되받아치기: 돌진한 쪽이 크게 튕겨 나가고 잠깐 기절
      this.knock(attacker, -nx, -nz, PARRY_KNOCK, PARRY_STUN_MS, now, victim.id);
      attacker.dashUntil = 0;
      victim.vx += nx * 1.5;
      victim.vz += nz * 1.5;
      this.event("parry", victim.x, victim.z);
    } else if (blocking) {
      this.knock(victim, nx, nz, BLOCKED_SIDE_KNOCK, 0, now, attacker.id);
      attacker.dashUntil = 0;
      this.event("block", victim.x, victim.z);
    } else {
      this.knock(victim, nx, nz, HIT_KNOCK, HIT_STUN_MS, now, attacker.id);
      // 맞힌 쪽은 반동으로 멈춤
      attacker.vx *= 0.2;
      attacker.vz *= 0.2;
      attacker.dashUntil = 0;
      this.event("hit", victim.x, victim.z);
    }
  }

  private knock(f: Fighter, nx: number, nz: number, speed: number, stunMs: number, now: number, by: string) {
    f.vx = nx * speed;
    f.vz = nz * speed;
    f.dashUntil = 0;
    if (stunMs > 0) {
      f.stunnedUntil = now + stunMs;
      f.blockUntil = 0;
    }
    f.lastHitBy = by;
  }

  /** 클라 연출용 이벤트 (cue = "hit:x:z") */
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
      p.flag = f.out ? "fell" : f.falling ? "falling" : now < f.dashUntil ? "dash" : now < f.blockUntil ? "block" : "";
      p.value = f.kos;
      // 쿨타임 표시: react = 돌진 남은 쿨타임(10ms 단위), 0이면 준비됨
      p.react = Math.max(0, Math.ceil((f.dashReadyAt - now) / 10));
    }
  }

  isFinished() {
    const alive = this.f.filter((f) => !f.out && !f.falling).length;
    const stillFalling = this.f.some((f) => f.falling && !f.out);
    return this.settled(alive <= (this.f.length > 1 ? 1 : 0) && !stillFalling);
  }

  botTick() {
    const now = this.ctx.now();
    const t = (now - this.t0) / 1000;
    const radius = sumoRadius(t);
    for (const id of this.ctx.bots) {
      const me = this.f.find((x) => x.id === id);
      if (!me || me.out || me.falling) continue;
      const b = (this.bot[id] ??= { nextThink: 0, target: "", wantDashAt: 0 });
      const others = this.f.filter((x) => x.id !== id && !x.out && !x.falling);

      // 날아오는 돌진은 막기 (반응 속도와 실수 있음)
      for (const o of others) {
        if (now < o.dashUntil) {
          const d = Math.hypot(o.x - me.x, o.z - me.z);
          const toMe = (Math.sin(o.rot) * (me.x - o.x) + Math.cos(o.rot) * (me.z - o.z)) / (d || 1);
          if (d < 3 && toMe > 0.7 && Math.random() < 0.06) {
            // 공격자 쪽을 바라보고 방어
            me.rot = Math.atan2(o.x - me.x, o.z - me.z);
            this.onInput(id, { type: "action", kind: "b" });
          }
        }
      }

      if (now >= b.nextThink) {
        b.nextThink = now + 300 + Math.random() * 300;
        const nearest = others.sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0];
        b.target = nearest?.id ?? "";
      }
      const tgt = others.find((x) => x.id === b.target);
      const dc = Math.hypot(me.x, me.z);
      let mx = 0;
      let mz = 0;
      if (dc > radius - 1.2) {
        // 가장자리면 가운데로
        mx = -me.x / dc;
        mz = -me.z / dc;
      } else if (tgt) {
        const dx = tgt.x - me.x;
        const dz = tgt.z - me.z;
        const d = Math.hypot(dx, dz) || 1;
        mx = dx / d;
        mz = dz / d;
        if (d < 2.6 && now >= me.dashReadyAt && Math.random() < 0.03) {
          this.onInput(id, { type: "move", x: mx, z: mz });
          this.onInput(id, { type: "action", kind: "a" });
          continue;
        }
      }
      this.onInput(id, { type: "move", x: mx * 0.85, z: mz * 0.85 });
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

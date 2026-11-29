// 가짜 찾기. 한 명만 몰래 가짜. 진짜들은 비밀 색 발판을 받고, 가짜는 색을 모름.
// 1) 비밀 지시 확인 → 2) 15초 동안 자유롭게 움직이기 → 3) 가짜 투표 → 4) 결과 공개.
// 가짜가 표를 가장 많이 받으면(동점 제외) 진짜들 승리, 아니면 가짜 승리. 점수는 1대3 표와 같음.
import { ARENA_RADIUS, FAKE, FAKE_PADS, PLAYER_RADIUS, type FakeReveal } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { splitByMass } from "../core/bodies.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

const WALK_SPEED = 4.8;
const RESPONSE = 10;
const R = PLAYER_RADIUS;
const WALL = ARENA_RADIUS - R;

type Stage = "brief" | "move" | "vote" | "reveal" | "done";

interface W {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  inX: number;
  inZ: number;
  rot: number;
}

export class FakeHunt extends Minigame {
  readonly id = "fake";
  readonly mode = "ffa" as const;
  readonly durationMs = FAKE.briefMs + FAKE.moveMs + FAKE.voteMs + FAKE.revealMs + 2000;

  private w: W[] = [];
  private fake = "";
  private color = 0;
  private stage: Stage = "brief";
  private stageEnd = 0;
  private votes: Record<string, string> = {};
  private caught = false;
  private botPlan: Record<string, { goAt: number; wander: { x: number; z: number } }> = {};

  setup() {
    const ids = this.ctx.players;
    this.fake = ids[Math.floor(Math.random() * ids.length)];
    this.color = Math.floor(Math.random() * FAKE_PADS.length);
    const n = ids.length;
    this.w = ids.map((id, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 4;
      return { id, x: Math.sin(a) * 1.5, z: Math.cos(a) * 1.5, vx: 0, vz: 0, inX: 0, inZ: 0, rot: 0 };
    });
    this.sync();
  }

  start() {
    this.setStage("brief", FAKE.briefMs);
    for (const id of this.ctx.players) this.sendSecret(id);
  }

  private sendSecret(id: string) {
    this.ctx.sendTo(id, "secret", id === this.fake ? { role: "fake" } : { role: "normal", color: this.color });
  }

  private setStage(stage: Stage, ms: number) {
    this.stage = stage;
    this.stageEnd = this.ctx.now() + ms;
    this.ctx.state.cue = stage;
    this.ctx.state.cueSeq++;
    // 지금 단계가 끝나는 시각 (화면 타이머용)
    this.ctx.state.gameT0 = this.stageEnd;
  }

  onInput(playerId: string, input: MinigameInput) {
    if (input.type === "askSecret") {
      this.sendSecret(playerId);
      return;
    }
    if (input.type === "vote") {
      if (this.stage !== "vote" || input.target === playerId || !this.ctx.players.includes(input.target)) return;
      this.votes[playerId] = input.target;
      this.syncVotes();
      return;
    }
    if (input.type !== "move") return;
    const w = this.w.find((x) => x.id === playerId);
    if (!w) return;
    const len = Math.hypot(input.x, input.z);
    const k = len > 1 ? 1 / len : 1;
    w.inX = input.x * k;
    w.inZ = input.z * k;
  }

  tick(dtMs: number) {
    const now = this.ctx.now();
    const dt = dtMs / 1000;
    if (now >= this.stageEnd) {
      if (this.stage === "brief") this.setStage("move", FAKE.moveMs);
      else if (this.stage === "move") {
        for (const w of this.w) {
          w.inX = 0;
          w.inZ = 0;
        }
        this.setStage("vote", FAKE.voteMs);
      } else if (this.stage === "vote") this.reveal();
      else if (this.stage === "reveal") this.stage = "done";
    }
    if (this.stage === "vote" && Object.keys(this.votes).length >= this.ctx.players.length) {
      // 모두 투표하면 바로 공개
      this.reveal();
    }

    const canMove = this.stage === "move";
    for (const w of this.w) {
      const tx = canMove ? w.inX * WALK_SPEED : 0;
      const tz = canMove ? w.inZ * WALK_SPEED : 0;
      const resp = Math.min(1, RESPONSE * dt);
      w.vx += (tx - w.vx) * resp;
      w.vz += (tz - w.vz) * resp;
      w.x += w.vx * dt;
      w.z += w.vz * dt;
      if (Math.hypot(w.inX, w.inZ) > 0.2 && canMove) w.rot = Math.atan2(w.inX, w.inZ);
      const d = Math.hypot(w.x, w.z);
      if (d > WALL) {
        w.x *= WALL / d;
        w.z *= WALL / d;
      }
    }
    // 서로 밀기
    for (let i = 0; i < this.w.length; i++) {
      for (let j = i + 1; j < this.w.length; j++) {
        const a = this.w[i];
        const b = this.w[j];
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
    this.sync();
  }

  private reveal() {
    if (this.stage === "reveal" || this.stage === "done") return;
    const count: Record<string, number> = {};
    for (const t of Object.values(this.votes)) count[t] = (count[t] ?? 0) + 1;
    const fakeVotes = count[this.fake] ?? 0;
    this.caught = fakeVotes > 0 && Object.entries(count).every(([id, c]) => id === this.fake || c < fakeVotes);
    const info: FakeReveal = { fake: this.fake, color: this.color, votes: this.votes, caught: this.caught };
    this.ctx.state.gameData = JSON.stringify(info);
    this.setStage("reveal", FAKE.revealMs);
  }

  private syncVotes() {
    // 투표 중에는 누가 투표했는지만 (대상은 숨김)
    for (const id of this.ctx.players) this.player(id).flag = this.votes[id] ? "voted" : "";
  }

  private sync() {
    for (const w of this.w) {
      const p = this.player(w.id);
      p.x = w.x;
      p.y = 0;
      p.z = w.z;
      p.rot = w.rot;
    }
  }

  isFinished() {
    return this.stage === "done";
  }

  botTick() {
    const now = this.ctx.now();
    const pad = FAKE_PADS[this.color];
    for (const id of this.ctx.bots) {
      const me = this.w.find((x) => x.id === id)!;
      const plan = (this.botPlan[id] ??= {
        goAt: this.stageEnd + 3000 + Math.random() * 7000,
        wander: { x: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 6 },
      });
      if (this.stage === "move") {
        let tx: number;
        let tz: number;
        if (id === this.fake) {
          // 가짜: 다른 사람들 가운데를 슬쩍 따라감
          const others = this.w.filter((x) => x.id !== id);
          tx = others.reduce((s, o) => s + o.x, 0) / others.length;
          tz = others.reduce((s, o) => s + o.z, 0) / others.length;
        } else if (now < plan.goAt) {
          tx = plan.wander.x;
          tz = plan.wander.z;
        } else {
          tx = pad.x;
          tz = pad.z;
        }
        const dx = tx - me.x;
        const dz = tz - me.z;
        const d = Math.hypot(dx, dz);
        const sp = d > 0.4 ? 0.7 : 0;
        this.onInput(id, { type: "move", x: (dx / (d || 1)) * sp, z: (dz / (d || 1)) * sp });
      } else if (this.stage === "vote" && !this.votes[id] && Math.random() < 0.02) {
        // 진짜 봇: 발판에서 가장 먼 사람을 의심 / 가짜 봇: 아무 진짜나
        const others = this.w.filter((x) => x.id !== id);
        let target: W;
        if (id === this.fake) target = others[Math.floor(Math.random() * others.length)];
        else
          target = others.sort(
            (a, b) => Math.hypot(b.x - pad.x, b.z - pad.z) - Math.hypot(a.x - pad.x, a.z - pad.z) + (Math.random() - 0.5) * 2,
          )[0];
        this.onInput(id, { type: "vote", target: target.id });
      }
    }
  }

  result(): RoundResult {
    const trio = this.ctx.players.filter((id) => id !== this.fake);
    return { kind: "solo", solo: this.fake, trio, soloWins: !this.caught };
  }
}

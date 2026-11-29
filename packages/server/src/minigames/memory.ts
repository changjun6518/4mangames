// 기억력 O/X. 복잡한 그림을 10초 보여 준 뒤 O/X 문제 4개.
// 대답은 몸으로: 왼쪽 절반 = O, 오른쪽 절반 = X. 시간이 끝났을 때 서 있는 쪽이 내 답. 몸싸움(밀기) 가능.
// 맞힌 개수로 순위.
import { ARENA_RADIUS, MEMORY, PLAYER_RADIUS, makeMemoryQuestions, type MemoryData, type MemoryQuestion } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { splitByMass } from "../core/bodies.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

const WALK_SPEED = 5;
const RESPONSE = 10;
const R = PLAYER_RADIUS;
const WALL = ARENA_RADIUS - R;

type Stage = MemoryData["stage"];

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

export class MemoryQuiz extends Minigame {
  readonly id = "memory";
  readonly mode = "ffa" as const;
  readonly durationMs = MEMORY.showMs + MEMORY.questions * (MEMORY.askMs + MEMORY.answerMs) + 3000;

  private w: W[] = [];
  private seed = 0;
  private qs: MemoryQuestion[] = [];
  private q = 0;
  private stage: Stage = "show";
  private stageEnd = 0;
  private correct: Record<string, number> = {};
  private botPlan: Record<string, { at: number; side: number }> = {};

  setup() {
    this.seed = (Math.random() * 2 ** 31) | 0;
    this.qs = makeMemoryQuestions(this.seed);
    const n = this.ctx.players.length;
    this.w = this.ctx.players.map((id, i) => {
      // 가운데 흰 줄 위에 세로로 줄 세움 (처음엔 아무 답도 아닌 상태)
      const z = (i - (n - 1) / 2) * 1.1;
      return { id, x: 0, z, vx: 0, vz: 0, inX: 0, inZ: 0, rot: Math.PI };
    });
    for (const id of this.ctx.players) this.correct[id] = 0;
    this.sync();
  }

  start() {
    this.setStage("show", MEMORY.showMs);
  }

  private setStage(stage: Stage, ms: number) {
    this.stage = stage;
    this.stageEnd = this.ctx.now() + ms;
    this.ctx.state.cue = stage === "answer" ? `answer${this.q}` : stage;
    this.ctx.state.cueSeq++;
    this.ctx.state.gameT0 = this.stageEnd;
    const d: MemoryData = { stage, q: this.q, total: this.qs.length };
    if (stage === "show") d.seed = this.seed;
    if (stage === "ask" || stage === "answer") d.text = this.qs[this.q].text;
    if (stage === "answer") d.answer = this.qs[this.q].answer;
    this.ctx.state.gameData = JSON.stringify(d);
    if (stage === "ask") this.botPlan = {};
  }

  /** 서 있는 쪽: 1 = O(왼쪽), -1 = X(오른쪽), 0 = 가운데(무응답) */
  private side(w: W) {
    if (w.x < -MEMORY.midHalf) return 1;
    if (w.x > MEMORY.midHalf) return -1;
    return 0;
  }

  private judge() {
    const ans = this.qs[this.q].answer ? 1 : -1;
    for (const w of this.w) {
      const ok = this.side(w) === ans;
      if (ok) this.correct[w.id]++;
      const p = this.player(w.id);
      p.flag = ok ? "right" : "wrong";
      p.value = this.correct[w.id];
    }
  }

  onInput(playerId: string, input: MinigameInput) {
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
      if (this.stage === "show") this.setStage("ask", MEMORY.askMs);
      else if (this.stage === "ask") {
        this.judge();
        this.setStage("answer", MEMORY.answerMs);
      } else if (this.stage === "answer") {
        for (const id of this.ctx.players) this.player(id).flag = "";
        this.q++;
        if (this.q < this.qs.length) this.setStage("ask", MEMORY.askMs);
        else this.setStage("done", 0);
      }
    }

    // 그림 보는 동안과 정답 공개 동안은 못 움직임
    const canMove = this.stage === "ask";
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
    for (let i = 0; i < this.w.length; i++) {
      for (let j = i + 1; j < this.w.length; j++) {
        const a = this.w[i];
        const b = this.w[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1e-4;
        const overlap = 2 * R - dist;
        if (overlap <= 0) continue;
        const [ka, kb] = splitByMass(a, b);
        a.x -= (dx / dist) * overlap * ka;
        a.z -= (dz / dist) * overlap * ka;
        b.x += (dx / dist) * overlap * kb;
        b.z += (dz / dist) * overlap * kb;
      }
    }
    this.sync();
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
    if (this.stage !== "ask") {
      for (const id of this.ctx.bots) this.onInput(id, { type: "move", x: 0, z: 0 });
      return;
    }
    const now = this.ctx.now();
    const ans = this.qs[this.q].answer ? 1 : -1;
    for (const id of this.ctx.bots) {
      const me = this.w.find((x) => x.id === id)!;
      // 봇은 65% 확률로 맞는 쪽, 고민하다가 늦게 움직이기도 함
      const plan = (this.botPlan[id] ??= { at: now + 500 + Math.random() * 3500, side: Math.random() < 0.65 ? ans : -ans });
      if (now < plan.at) continue;
      const tx = plan.side === 1 ? -2.6 : 2.6;
      const dx = tx - me.x;
      const dz = 0.5 - me.z;
      const d = Math.hypot(dx, dz);
      const sp = d > 0.3 ? 0.9 : 0;
      this.onInput(id, { type: "move", x: (dx / (d || 1)) * sp, z: (dz / (d || 1)) * sp });
    }
  }

  result(): RoundResult {
    return { kind: "ffa", ranking: this.rankBy((id) => this.correct[id]) };
  }
}

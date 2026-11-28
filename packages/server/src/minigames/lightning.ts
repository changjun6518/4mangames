// 번개 반응 (개인전). 하늘이 번쩍이면 가장 먼저 탭. 천둥(가짜 신호)에 누르면 그 라운드 실격.
// 라운드마다 반응 순서대로 3/2/1/0점, 3라운드 합계로 순위. 동점이면 반응 시간 합이 짧은 쪽.
import type { RoundResult } from "../core/scoring.ts";
import { Minigame, type MinigameInput } from "./Minigame.ts";

// ---- 튜닝 값
const ROUNDS = 3;
/** 기다리는 시간 (ms) 범위 */
const WAIT_MIN = 1800;
const WAIT_MAX = 4800;
/** 가짜 천둥이 1번 / 2번 나올 확률 */
const THUNDER_ONCE = 0.55;
const THUNDER_TWICE = 0.25;
/** 번개 후 이 시간 안에 안 누르면 그 라운드 끝 */
const REACT_WINDOW = 2000;
/** 라운드 결과를 보여주는 시간 */
const RESULT_MS = 2200;
/** 라운드 첫 대기 전 숨 고르기 */
const READY_MS = 1200;
const ROUND_POINTS = [3, 2, 1];

type Cue = "ready" | "wait" | "thunder" | "flash" | "result";

export class Lightning extends Minigame {
  readonly id = "lightning";
  readonly mode = "ffa" as const;
  readonly durationMs = 45000;

  private round = 0;
  private cueAt = 0;
  private flashAt = 0;
  private thunders: number[] = [];
  private nextAt = 0;
  private points: Record<string, number> = {};
  private reactSum: Record<string, number> = {};
  /** 이번 라운드 반응: ms, 또는 -1 = 실격 */
  private reacts: Record<string, number> = {};
  private done = false;
  private botPlan: Record<string, number> = {};

  setup() {
    const n = this.ctx.players.length;
    this.ctx.players.forEach((id, i) => {
      this.points[id] = 0;
      this.reactSum[id] = 0;
      // 카메라 앞에 한 줄로 섬
      const p = this.player(id);
      p.x = (i - (n - 1) / 2) * 1.6;
      p.z = 1.5;
      p.rot = 0;
    });
  }

  start() {
    this.nextRound();
  }

  private setCue(cue: Cue) {
    this.ctx.state.cue = cue;
    this.ctx.state.cueSeq++;
    this.cueAt = this.ctx.now();
  }

  private nextRound() {
    this.round++;
    this.reacts = {};
    this.botPlan = {};
    for (const id of this.ctx.players) {
      const p = this.player(id);
      p.flag = "";
      p.react = 0;
    }
    const now = this.ctx.now();
    const wait = WAIT_MIN + Math.random() * (WAIT_MAX - WAIT_MIN);
    this.flashAt = now + READY_MS + wait;
    this.thunders = [];
    const r = Math.random();
    const count = r < THUNDER_TWICE ? 2 : r < THUNDER_TWICE + THUNDER_ONCE ? 1 : 0;
    for (let i = 0; i < count; i++) {
      // 천둥은 대기 시간 중간쯤, 번개와 최소 0.6초 떨어지게
      this.thunders.push(now + READY_MS + 400 + Math.random() * Math.max(0, wait - 1000));
    }
    this.thunders.sort((a, b) => a - b);
    this.ctx.state.gameText = `${this.round} / ${ROUNDS} 라운드`;
    this.setCue("ready");
  }

  tick() {
    const now = this.ctx.now();
    const cue = this.ctx.state.cue as Cue;

    if (cue === "ready" && now - this.cueAt >= READY_MS) this.setCue("wait");

    if (cue === "wait" || cue === "thunder") {
      if (this.thunders.length && now >= this.thunders[0]) {
        this.thunders.shift();
        this.setCue("thunder");
      } else if (cue === "thunder" && now - this.cueAt > 500) {
        this.setCue("wait");
      }
      if (now >= this.flashAt) {
        this.flashAt = now;
        this.setCue("flash");
      }
    }

    if (cue === "flash") {
      const allIn = this.ctx.players.every((id) => id in this.reacts);
      if (allIn || now - this.flashAt >= REACT_WINDOW) this.scoreRound();
    }

    if (cue === "result" && now - this.cueAt >= RESULT_MS) {
      if (this.round >= ROUNDS) this.done = true;
      else this.nextRound();
    }
  }

  private scoreRound() {
    const valid = this.ctx.players.filter((id) => (this.reacts[id] ?? -1) >= 0).sort((a, b) => this.reacts[a] - this.reacts[b]);
    valid.forEach((id, i) => {
      // 같은 ms는 같은 점수
      const place = valid.findIndex((x) => this.reacts[x] === this.reacts[id]);
      this.points[id] += ROUND_POINTS[place] ?? 0;
      this.reactSum[id] += this.reacts[id];
      if (i === 0) this.player(id).flag = "best";
    });
    for (const id of this.ctx.players) {
      if (!valid.includes(id)) {
        this.reactSum[id] += REACT_WINDOW;
        if (this.reacts[id] === undefined) this.player(id).flag = "slow";
      }
      this.player(id).value = this.points[id];
    }
    this.setCue("result");
  }

  onInput(playerId: string, input: MinigameInput) {
    if (input.type !== "tap" || playerId in this.reacts) return;
    const cue = this.ctx.state.cue as Cue;
    const p = this.player(playerId);
    if (cue === "wait" || cue === "thunder") {
      this.reacts[playerId] = -1;
      p.flag = "early";
    } else if (cue === "flash") {
      const ms = Math.max(0, Math.round(input.at - this.flashAt));
      this.reacts[playerId] = ms;
      p.react = ms;
      p.flag = "tapped";
    }
  }

  botTick() {
    const cue = this.ctx.state.cue as Cue;
    const now = this.ctx.now();
    for (const id of this.ctx.bots) {
      if (id in this.reacts) continue;
      if (cue === "thunder" && this.botPlan[id] === undefined) {
        // 가끔 천둥에 속음
        this.botPlan[id] = Math.random() < 0.15 ? now + 150 : Infinity;
      }
      if (cue === "flash" && (this.botPlan[id] === undefined || this.botPlan[id] === Infinity)) {
        this.botPlan[id] = this.flashAt + 230 + Math.random() * 300;
      }
      if (this.botPlan[id] !== undefined && now >= this.botPlan[id]) {
        this.onInput(id, { type: "tap", at: now });
      }
    }
  }

  isFinished() {
    return this.done;
  }

  result(): RoundResult {
    // 점수 높은 순, 같으면 반응 시간 합 짧은 순
    return { kind: "ffa", ranking: this.rankBy((id) => this.points[id] * 100000 - this.reactSum[id]) };
  }
}

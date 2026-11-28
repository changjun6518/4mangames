// 더미 미니게임: 먼저 20번 탭 (개인전)
import type { RoundResult } from "../core/scoring.ts";
import { Minigame, type MinigameInput, type MinigameView } from "./Minigame.ts";

const TARGET_TAPS = 20;
const DURATION_MS = 15000;

export class TapRace extends Minigame {
  readonly id = "tap-race";
  readonly mode = "ffa" as const;
  readonly durationMs = DURATION_MS;

  private taps: Record<string, number> = {};
  private finishedAt: Record<string, number> = {};

  start() {
    for (const id of this.ctx.players) this.taps[id] = 0;
  }

  onInput(playerId: string, input: MinigameInput) {
    if (input.type !== "tap" || this.finishedAt[playerId] !== undefined) return;
    if (!(playerId in this.taps)) return;
    this.taps[playerId]++;
    if (this.taps[playerId] >= TARGET_TAPS) this.finishedAt[playerId] = this.ctx.now();
  }

  isFinished() {
    return this.ctx.players.every((id) => this.finishedAt[id] !== undefined);
  }

  result(): RoundResult {
    const finished = this.ctx.players
      .filter((id) => this.finishedAt[id] !== undefined)
      .sort((a, b) => this.finishedAt[a] - this.finishedAt[b]);
    const rest = this.ctx.players.filter((id) => this.finishedAt[id] === undefined);

    const groups: string[][] = [];
    // 도착한 사람: 같은 ms면 공동 순위
    for (const id of finished) {
      const last = groups[groups.length - 1];
      if (last && this.finishedAt[last[0]] === this.finishedAt[id]) last.push(id);
      else groups.push([id]);
    }
    // 못 끝낸 사람: 탭 수 많은 순, 같으면 공동
    const byTaps = new Map<number, string[]>();
    for (const id of rest) {
      const t = this.taps[id];
      byTaps.set(t, [...(byTaps.get(t) ?? []), id]);
    }
    [...byTaps.keys()].sort((a, b) => b - a).forEach((t) => groups.push(byTaps.get(t)!));
    return { kind: "ffa", ranking: groups };
  }

  view(): MinigameView {
    const done = Object.keys(this.finishedAt).length;
    return { values: { ...this.taps }, goal: TARGET_TAPS, text: `${done}명 도착` };
  }
}

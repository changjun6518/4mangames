// 더미 미니게임: 팀 합계 탭 (2대2)
import { TEAM_NAMES } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import { Minigame, type MinigameInput, type MinigameView } from "./Minigame.ts";

const DURATION_MS = 10000;

export class TeamTap extends Minigame {
  readonly id = "team-tap";
  readonly mode = "2v2" as const;
  readonly durationMs = DURATION_MS;

  private taps: Record<string, number> = {};

  start() {
    for (const id of this.ctx.players) this.taps[id] = 0;
  }

  onInput(playerId: string, input: MinigameInput) {
    if (input.type === "tap" && playerId in this.taps) this.taps[playerId]++;
  }

  private teamSum(i: 0 | 1) {
    return this.ctx.teams![i].reduce((s, id) => s + (this.taps[id] ?? 0), 0);
  }

  result(): RoundResult {
    const a = this.teamSum(0);
    const b = this.teamSum(1);
    return { kind: "teams", teams: this.ctx.teams!, winner: a === b ? "draw" : a > b ? 0 : 1 };
  }

  view(): MinigameView {
    return {
      values: { ...this.taps },
      goal: 60,
      text: `${TEAM_NAMES[0]} ${this.teamSum(0)} : ${this.teamSum(1)} ${TEAM_NAMES[1]}`,
    };
  }
}

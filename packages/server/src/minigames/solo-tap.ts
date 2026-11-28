// 더미 미니게임: 혼자 대 셋 연타 (1대3)
// 혼자인 사람의 탭은 (세 명 쪽 인원수)배로 계산. 같으면 세 명 쪽 승리.
import type { RoundResult } from "../core/scoring.ts";
import { Minigame, type MinigameInput, type MinigameView } from "./Minigame.ts";

const DURATION_MS = 10000;

export class SoloTap extends Minigame {
  readonly id = "solo-tap";
  readonly mode = "1v3" as const;
  readonly durationMs = DURATION_MS;

  private taps: Record<string, number> = {};

  start() {
    for (const id of this.ctx.players) this.taps[id] = 0;
  }

  onInput(playerId: string, input: MinigameInput) {
    if (input.type === "tap" && playerId in this.taps) this.taps[playerId]++;
  }

  private scores() {
    const trio = this.ctx.trio!;
    const solo = (this.taps[this.ctx.solo!] ?? 0) * trio.length;
    const trioSum = trio.reduce((s, id) => s + (this.taps[id] ?? 0), 0);
    return { solo, trioSum };
  }

  result(): RoundResult {
    const { solo, trioSum } = this.scores();
    return { kind: "solo", solo: this.ctx.solo!, trio: this.ctx.trio!, soloWins: solo > trioSum };
  }

  view(): MinigameView {
    const { solo, trioSum } = this.scores();
    return { values: { ...this.taps }, goal: 60, text: `혼자 ${solo} : ${trioSum} 셋` };
  }
}

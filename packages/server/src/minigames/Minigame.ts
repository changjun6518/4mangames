// S6 미니게임 공통 틀. 미니게임 하나 = 이 클래스를 상속한 파일 하나.
// 미니게임은 방 상태(state) 중 자기 몫(player의 x/z/value/flag, items, cue, gameText)만 씁니다.
// 방 진행, 점수 환산, 다른 미니게임은 건드리지 않습니다.

import type { GameMode } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";
import type { PartyState, Player } from "../rooms/schema.ts";

export interface MinigameContext {
  state: PartyState;
  /** 이번 판에 참가하는 모든 플레이어 id (입장 순) */
  players: string[];
  /** 그중 서버 봇 id (botTick에서 입력을 대신 넣어줌) */
  bots: string[];
  /** 2대2일 때 팀 */
  teams?: [string[], string[]];
  /** 1대3일 때 혼자인 사람과 세 명 */
  solo?: string;
  trio?: string[];
  /** 서버 시각(ms) */
  now(): number;
  /** 한 사람에게만 메시지 보내기 (비밀 지시 등). 봇이면 무시됨 */
  sendTo(playerId: string, type: string, msg: unknown): void;
}

export type MinigameInput =
  /** at: 서버 시각으로 환산된 탭 시각 */
  | { type: "tap"; at: number }
  /** 조이스틱 방향, 길이 0~1 */
  | { type: "move"; x: number; z: number }
  /** 버튼: a = 첫째(점프/돌진), b = 둘째(방어) */
  | { type: "action"; kind: "a" | "b" }
  /** 투표 */
  | { type: "vote"; target: string }
  /** 비밀 지시 다시 받기 */
  | { type: "askSecret" };

export abstract class Minigame {
  abstract readonly id: string;
  abstract readonly mode: GameMode;
  /** 플레이 시간 상한(ms). 이 시간이 지나면 강제로 끝남 */
  abstract readonly durationMs: number;

  constructor(protected ctx: MinigameContext) {}

  /** 설명 화면이 뜰 때 (캐릭터 배치 등) */
  setup(): void {}
  /** 카운트다운이 끝나고 플레이가 시작될 때 */
  start(): void {}
  /** 서버 틱마다 (dt: ms) */
  tick(_dtMs: number): void {}
  /** 봇 입력 넣기 (onInput을 대신 부름) */
  botTick(_dtMs: number): void {}
  /** 플레이 중 입력 */
  abstract onInput(playerId: string, input: MinigameInput): void;
  /** 시간 전에 끝났는지 */
  isFinished(): boolean {
    return false;
  }
  /** 끝났을 때 결과. 점수 환산은 하지 않음 */
  abstract result(): RoundResult;

  private settledSince = 0;

  /**
   * 끝 조건이 holdMs 동안 계속 참이면 true.
   * 마지막으로 떨어진 사람이 끝까지 떨어지고, 남은 사람이 잠깐 보이도록 바로 끝내지 않음.
   */
  protected settled(cond: boolean, holdMs = 1500): boolean {
    if (!cond) {
      this.settledSince = 0;
      return false;
    }
    const now = this.ctx.now();
    if (!this.settledSince) this.settledSince = now;
    return now - this.settledSince >= holdMs;
  }

  protected player(id: string): Player {
    return this.ctx.state.players.get(id)!;
  }

  /** 값이 큰 순서로 묶어서 개인전 순위 만들기 (같은 값은 공동) */
  protected rankBy(score: (id: string) => number): string[][] {
    const groups = new Map<number, string[]>();
    for (const id of this.ctx.players) {
      const s = score(id);
      groups.set(s, [...(groups.get(s) ?? []), id]);
    }
    return [...groups.keys()].sort((a, b) => b - a).map((k) => groups.get(k)!);
  }
}

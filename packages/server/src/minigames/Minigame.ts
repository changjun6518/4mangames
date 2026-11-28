// S6 미니게임 공통 틀. 미니게임 하나 = 이 클래스를 상속한 파일 하나.
// 미니게임은 이 틀 밖의 코드(방, 점수, 다른 미니게임)를 건드리지 않습니다.

import type { GameMode } from "@party/shared";
import type { RoundResult } from "../core/scoring.ts";

export interface MinigameContext {
  /** 이번 판에 참가하는 모든 플레이어 id (입장 순) */
  players: string[];
  /** 2대2일 때 팀 */
  teams?: [string[], string[]];
  /** 1대3일 때 혼자인 사람과 세 명 */
  solo?: string;
  trio?: string[];
  /** 서버 시각(ms) */
  now(): number;
}

export type MinigameInput = { type: "tap" };

/** 클라이언트에 보여줄 공통 표시값. 진짜 미니게임은 나중에 자기 상태를 따로 가짐 */
export interface MinigameView {
  /** 플레이어별 숫자 (예: 탭 수) */
  values: Record<string, number>;
  /** 화면 상단에 크게 보일 한 줄 (예: "빨강팀 34 : 28 파랑팀") */
  text: string;
  /** 진행 막대 기준값 (values / goal) */
  goal: number;
}

export abstract class Minigame {
  abstract readonly id: string;
  abstract readonly mode: GameMode;
  /** 플레이 시간(ms). 이 시간이 지나면 강제로 끝남 */
  abstract readonly durationMs: number;

  constructor(protected ctx: MinigameContext) {}

  /** 카운트다운이 끝나고 플레이가 시작될 때 */
  start(): void {}
  /** 서버 틱마다 (dt: ms) */
  tick(_dtMs: number): void {}
  /** 플레이 중 입력 */
  abstract onInput(playerId: string, input: MinigameInput): void;
  /** 시간 전에 끝났는지 (예: 모두 목표 달성) */
  isFinished(): boolean {
    return false;
  }
  /** 끝났을 때 결과. 점수 환산은 하지 않음 */
  abstract result(): RoundResult;
  abstract view(): MinigameView;
}

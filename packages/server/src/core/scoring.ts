// 점수 규칙(기획서 '점수 규칙' 표). 미니게임은 순위나 이긴 쪽만 돌려주고,
// 점수 환산은 전부 여기서 합니다. 배점을 바꿀 때는 이 파일만 고칩니다.

export const FFA_POINTS = [5, 3, 2, 1];
/** 인원수별 개인전 배점 (4명 이하는 위 표) */
export function ffaPoints(n: number): number[] {
  if (n >= 6) return [7, 5, 3, 2, 1, 0];
  if (n === 5) return [6, 4, 3, 2, 1];
  return FFA_POINTS;
}
export const TEAM_POINTS = { win: 4, lose: 1, draw: 2 };
export const SOLO_POINTS = {
  soloWin: { solo: 7, trio: 1 },
  trioWin: { solo: 0, trio: 3 },
};

/** 미니게임이 돌려주는 결과 */
export type RoundResult =
  /** 개인전: 잘한 순서대로 묶음. 같은 묶음은 공동 순위 */
  | { kind: "ffa"; ranking: string[][] }
  /** 2대2 */
  | { kind: "teams"; teams: [string[], string[]]; winner: 0 | 1 | "draw" }
  /** 1대3 */
  | { kind: "solo"; solo: string; trio: string[]; soloWins: boolean };

export function pointsForRound(result: RoundResult, double = false): Record<string, number> {
  const out: Record<string, number> = {};
  const mul = double ? 2 : 1;

  if (result.kind === "ffa") {
    let place = 0; // 0부터. 공동 순위 뒤는 인원수만큼 건너뜀 (1,1,3,4)
    const table = ffaPoints(result.ranking.flat().length);
    for (const group of result.ranking) {
      const pts = table[place] ?? 0;
      for (const id of group) out[id] = pts * mul;
      place += group.length;
    }
  } else if (result.kind === "teams") {
    result.teams.forEach((team, i) => {
      const pts =
        result.winner === "draw" ? TEAM_POINTS.draw : result.winner === i ? TEAM_POINTS.win : TEAM_POINTS.lose;
      for (const id of team) out[id] = pts * mul;
    });
  } else {
    const table = result.soloWins ? SOLO_POINTS.soloWin : SOLO_POINTS.trioWin;
    out[result.solo] = table.solo * mul;
    for (const id of result.trio) out[id] = table.trio * mul;
  }
  return out;
}

export interface Standing {
  id: string;
  total: number;
  /** 판 1위 횟수 (그 판 최고 점수를 받은 횟수) */
  firsts: number;
  /** 마지막 판에서 받은 점수 */
  lastRound: number;
  /** 동점이 끝까지 같을 때 안정적으로 정렬하기 위한 입장 순서 */
  joinOrder: number;
}

export function compareStandings(a: Standing, b: Standing): number {
  return b.total - a.total || b.firsts - a.firsts || b.lastRound - a.lastRound;
}

/** 총점 → 1등 횟수 → 마지막 판 점수 순으로 정렬하고 순위(공동 포함)를 매김 */
export function rankStandings(list: Standing[]): { id: string; rank: number }[] {
  const sorted = [...list].sort((a, b) => compareStandings(a, b) || a.joinOrder - b.joinOrder);
  const out: { id: string; rank: number }[] = [];
  sorted.forEach((s, i) => {
    const prev = sorted[i - 1];
    const rank = prev && compareStandings(prev, s) === 0 ? out[i - 1].rank : i + 1;
    out.push({ id: s.id, rank });
  });
  return out;
}

/** 한 판 점수 표에서 1위(최고 점수, 0점 초과)를 받은 사람들 */
export function roundTopIds(points: Record<string, number>): string[] {
  const max = Math.max(0, ...Object.values(points));
  if (max <= 0) return [];
  return Object.keys(points).filter((id) => points[id] === max);
}

// 판 순서 만들기와 팀/역할 배정.

export type Rng = () => number;

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 미니게임 목록에서 rounds판을 고릅니다. 골고루 나오도록 섞은 묶음을 차례로 쓰고,
 * 같은 미니게임이 연속으로 나오지 않게 합니다(종류가 2개 이상일 때).
 */
export function buildSchedule(pool: string[], rounds: number, rng: Rng = Math.random): string[] {
  if (pool.length === 0) return [];
  const out: string[] = [];
  let bag: string[] = [];
  while (out.length < rounds) {
    if (bag.length === 0) {
      bag = shuffle(pool, rng);
      const prev = out[out.length - 1];
      if (pool.length > 1 && bag[0] === prev) {
        [bag[0], bag[1]] = [bag[1], bag[0]];
      }
    }
    out.push(bag.shift()!);
  }
  return out;
}

/**
 * 2대2 팀 배정. 현재 순위(1위부터)를 받아 1위+4위 대 2위+3위.
 * 인원이 적으면 그대로 줄어듭니다(2명: 1대1, 3명: 1위 대 2위+3위).
 */
export function assignTeams(rankedIds: string[]): [string[], string[]] {
  // 지그재그: 1위+4위(+5위) 대 2위+3위(+6위)
  const team0: string[] = [];
  const team1: string[] = [];
  rankedIds.forEach((id, i) => (i % 4 === 0 || i % 4 === 3 ? team0 : team1).push(id));
  return [team0, team1];
}

/**
 * 1대3 혼자 역할. 현재 총점 최하위가 맡고, 직전에 혼자였던 사람은 건너뜁니다.
 */
export function pickSolo(rankedIds: string[], lastSoloId: string | null): string {
  for (let i = rankedIds.length - 1; i >= 0; i--) {
    if (rankedIds[i] !== lastSoloId || rankedIds.length === 1) return rankedIds[i];
  }
  return rankedIds[rankedIds.length - 1];
}

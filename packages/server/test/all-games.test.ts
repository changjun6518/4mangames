// 정원(4명) 봇으로 모든 미니게임을 끝까지 돌려 보는 테스트. (배점 함수는 6명까지 대비)
import { test } from "node:test";
import assert from "node:assert/strict";
import { PartyState, Player } from "../src/rooms/schema.ts";
import { MINIGAME_FACTORIES } from "../src/minigames/registry.ts";
import { pointsForRound } from "../src/core/scoring.ts";

for (const id of Object.keys(MINIGAME_FACTORIES)) {
  test(`4명 ${id}: 끝나고 모두 결과에 들어감`, () => {
    const state = new PartyState();
    const ids = ["a", "b", "c", "d"];
    ids.forEach((pid, i) => {
      const p = new Player();
      p.id = pid;
      p.color = i;
      state.players.set(pid, p);
    });
    let now = 1_000_000;
    const g = MINIGAME_FACTORIES[id]({ state, players: ids, bots: ids, now: () => now, sendTo: () => {} });
    g.setup();
    // 시작 위치가 겹치지 않음
    const ps = ids.map((pid) => state.players.get(pid)!);
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) assert.ok(Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z) > 0.9, `${id} 시작 위치 겹침 ${i},${j}`);
    g.start();
    while (now - 1_000_000 < g.durationMs && !g.isFinished()) {
      g.botTick(1000 / 30);
      g.tick(1000 / 30);
      now += 1000 / 30;
    }
    const pts = pointsForRound(g.result());
    assert.equal(Object.keys(pts).length, 4, `${id} 점수 받은 사람 수`);
  });
}

test("6명 개인전 배점 7,5,3,2,1,0", () => {
  const pts = pointsForRound({ kind: "ffa", ranking: [["a"], ["b"], ["c"], ["d"], ["e"], ["f"]] });
  assert.deepEqual(Object.values(pts), [7, 5, 3, 2, 1, 0]);
});

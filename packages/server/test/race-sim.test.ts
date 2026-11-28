// 추격 레이스를 네트워크 없이 봇 4명으로 빠르게 돌려보는 테스트.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PartyState, Player } from "../src/rooms/schema.ts";
import { ObstacleRace } from "../src/minigames/obstacle-race.ts";
import { generateCourse, onFloor } from "@party/shared";

function runRace(seed: number) {
  const state = new PartyState();
  const ids = ["a", "b", "c", "d"];
  for (const id of ids) {
    const p = new Player();
    p.id = id;
    state.players.set(id, p);
  }
  let now = 1_000_000;
  const realRandom = Math.random;
  let s = seed;
  Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  try {
    const g = new ObstacleRace({ state, players: ids, bots: ids, now: () => now });
    g.setup();
    g.start();
    const dt = 1000 / 30;
    while (now - 1_000_000 < g.durationMs && !g.isFinished()) {
      g.botTick();
      g.tick(dt);
      now += dt;
    }
    return { result: g.result(), flags: ids.map((id) => state.players.get(id)!.flag), secs: (now - 1_000_000) / 1000 };
  } finally {
    Math.random = realRandom;
  }
}

test("코스: 출발점과 결승 구역에 바닥이 있음", () => {
  for (let seed = 1; seed < 50; seed++) {
    const c = generateCourse(seed);
    assert.ok(onFloor(c, 0, -2));
    assert.ok(onFloor(c, 0, c.finishZ - 1));
    assert.equal(c.modules.length, 5);
  }
});

test("봇 4명 레이스가 끝까지 돌고 순위가 4명", () => {
  let finishers = 0;
  let outs = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const r = runRace(seed);
    assert.equal(r.result.kind, "ffa");
    const n = (r.result as { ranking: string[][] }).ranking.flat().length;
    assert.equal(n, 4);
    finishers += r.flags.filter((f) => f === "finish").length;
    outs += r.flags.filter((f) => f === "crushed" || f === "fell").length;
  }
  console.log(`봇 80명 중 결승 ${finishers}, 탈락 ${outs}`);
  // 너무 쉽지도 너무 어렵지도 않은지 대략 확인
  assert.ok(finishers > 10, "결승한 봇이 너무 적음");
  assert.ok(outs > 3, "탈락이 너무 적음");
});

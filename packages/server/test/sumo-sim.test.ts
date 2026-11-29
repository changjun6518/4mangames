// 밀어내기 아레나를 봇 4명으로 네트워크 없이 돌려보는 테스트.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PartyState, Player } from "../src/rooms/schema.ts";
import { Sumo } from "../src/minigames/sumo.ts";
import { sumoRadius, SUMO } from "@party/shared";

function run(seed: number) {
  const state = new PartyState();
  const ids = ["a", "b", "c", "d"];
  for (const id of ids) {
    const p = new Player();
    p.id = id;
    state.players.set(id, p);
  }
  let now = 1_000_000;
  const real = Math.random;
  let s = seed;
  Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  try {
    const g = new Sumo({ state, players: ids, bots: ids, now: () => now, sendTo: () => {} });
    g.setup();
    g.start();
    let hits = 0;
    let lastSeq = state.cueSeq;
    while (now - 1_000_000 < g.durationMs && !g.isFinished()) {
      g.botTick();
      g.tick(1000 / 30);
      now += 1000 / 30;
      if (state.cueSeq !== lastSeq) {
        hits++;
        lastSeq = state.cueSeq;
      }
    }
    return { secs: (now - 1_000_000) / 1000, hits, ranking: (g.result() as { ranking: string[][] }).ranking };
  } finally {
    Math.random = real;
  }
}

test("바닥 반지름이 줄어듦", () => {
  assert.equal(sumoRadius(0), SUMO.radiusStart);
  assert.ok(sumoRadius(30) < SUMO.radiusStart);
  assert.equal(sumoRadius(100), SUMO.radiusEnd);
});

test("봇 4명 밀어내기가 끝나고 승자가 한 명", () => {
  const times: number[] = [];
  for (let seed = 1; seed <= 15; seed++) {
    const r = run(seed);
    times.push(r.secs);
    assert.equal(r.ranking.flat().length, 4);
    assert.equal(r.ranking[0].length, 1, "1등이 한 명이어야 함");
    assert.ok(r.hits > 3, "부딪힘이 너무 적음");
  }
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  console.log(`평균 ${avg.toFixed(1)}초, 최소 ${Math.min(...times).toFixed(1)}, 최대 ${Math.max(...times).toFixed(1)}`);
});

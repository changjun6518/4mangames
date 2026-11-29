// 눈싸움을 봇 4명으로 돌려보는 테스트.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PartyState, Player } from "../src/rooms/schema.ts";
import { SnowFight } from "../src/minigames/snow.ts";

test("봇 4명 눈싸움: 눈덩이를 맞히고 끝남", () => {
  const passes: number[] = [];
  const lengths: number[] = [];
  for (let seed = 1; seed <= 12; seed++) {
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
      const g = new SnowFight({ state, players: ids, bots: ids, now: () => now, sendTo: () => {} });
      g.setup();
      g.start();
      let n = 0;
      let lastSeq = state.cueSeq;
      while (now - 1_000_000 < g.durationMs && !g.isFinished()) {
        g.botTick();
        g.tick(1000 / 30);
        now += 1000 / 30;
        if (state.cueSeq !== lastSeq && (state.cue.startsWith("freeze") || state.cue.startsWith("ko"))) n++;
        lastSeq = state.cueSeq;
      }
      passes.push(n);
      lengths.push((now - 1_000_000) / 1000);
      const ranking = (g.result() as { ranking: string[][] }).ranking;
      assert.equal(ranking.flat().length, 4);
      
    } finally {
      Math.random = real;
    }
  }
  const avg = (a: number[]) => (a.reduce((x, y) => x + y) / a.length).toFixed(1);
  console.log(`명중 평균 ${avg(passes)}, 판 길이 평균 ${avg(lengths)}초`);
  assert.ok(Math.min(...passes) >= 2);
});

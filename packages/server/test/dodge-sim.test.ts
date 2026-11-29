// 굴러온다!를 봇 4명으로 돌려보는 테스트.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PartyState, Player } from "../src/rooms/schema.ts";
import { Dodge } from "../src/minigames/dodge.ts";

test("봇 4명 굴러온다!: 끝까지 돌고 적당히 버팀", () => {
  const lengths: number[] = [];
  for (let seed = 1; seed <= 15; seed++) {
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
      const g = new Dodge({ state, players: ids, bots: ids, now: () => now, sendTo: () => {} });
      g.setup();
      g.start();
      while (now - 1_000_000 < g.durationMs && !g.isFinished()) {
        g.botTick();
        g.tick(1000 / 30);
        now += 1000 / 30;
      }
      lengths.push((now - 1_000_000) / 1000);
      assert.equal((g.result() as { ranking: string[][] }).ranking.flat().length, 4);
    } finally {
      Math.random = real;
    }
  }
  const avg = lengths.reduce((a, b) => a + b) / lengths.length;
  console.log(`판 길이 평균 ${avg.toFixed(1)}초, 최소 ${Math.min(...lengths).toFixed(1)}, 최대 ${Math.max(...lengths).toFixed(1)}`);
  assert.ok(avg > 15, "너무 빨리 끝남");
});

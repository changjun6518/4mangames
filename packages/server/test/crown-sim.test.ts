// 왕관 쟁탈전을 봇 4명으로 돌려보는 테스트.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PartyState, Player } from "../src/rooms/schema.ts";
import { CrownGrab } from "../src/minigames/crown.ts";

test("봇 4명 왕관 쟁탈전: 왕관이 여러 번 주인을 바꾸고 끝남", () => {
  const swaps: number[] = [];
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
      const g = new CrownGrab({ state, players: ids, bots: ids, now: () => now, sendTo: () => {} });
      g.setup();
      g.start();
      let holder = "";
      let n = 0;
      while (now - 1_000_000 < g.durationMs && !g.isFinished()) {
        g.botTick();
        g.tick(1000 / 30);
        now += 1000 / 30;
        const h = ids.find((id) => state.players.get(id)!.role === "crown") ?? "";
        if (h && h !== holder) n++;
        holder = h || holder;
      }
      swaps.push(n);
      lengths.push((now - 1_000_000) / 1000);
      assert.equal((g.result() as { ranking: string[][] }).ranking.flat().length, 4);
    } finally {
      Math.random = real;
    }
  }
  console.log(`왕관 주인 바뀐 횟수 평균 ${(swaps.reduce((a, b) => a + b) / swaps.length).toFixed(1)}, 판 길이 평균 ${(lengths.reduce((a, b) => a + b) / lengths.length).toFixed(1)}초`);
  assert.ok(Math.min(...swaps) >= 2, "왕관이 거의 안 뺏김");
});

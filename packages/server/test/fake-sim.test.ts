// 가짜 찾기를 봇 4명으로 돌려보는 테스트.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PartyState, Player } from "../src/rooms/schema.ts";
import { FakeHunt } from "../src/minigames/fake.ts";

test("봇 4명 가짜 찾기: 비밀 지시를 각자 받고, 투표 후 끝남", () => {
  let caught = 0;
  for (let seed = 1; seed <= 20; seed++) {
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
    const secrets: Record<string, { role: string; color?: number }> = {};
    try {
      const g = new FakeHunt({ state, players: ids, bots: ids, now: () => now, sendTo: (id, _t, msg) => (secrets[id] = msg as never) });
      g.setup();
      g.start();
      while (now - 1_000_000 < g.durationMs && !g.isFinished()) {
        g.botTick();
        g.tick(1000 / 30);
        now += 1000 / 30;
      }
      assert.ok(g.isFinished(), "끝나지 않음");
      const fakes = Object.values(secrets).filter((x) => x.role === "fake");
      assert.equal(fakes.length, 1, "가짜는 정확히 한 명");
      const colors = new Set(Object.values(secrets).filter((x) => x.role === "normal").map((x) => x.color));
      assert.equal(colors.size, 1, "진짜들은 같은 색");
      const r = g.result() as { kind: string; soloWins: boolean };
      assert.equal(r.kind, "solo");
      if (!r.soloWins) caught++;
    } finally {
      Math.random = real;
    }
  }
  console.log(`가짜가 잡힌 비율 ${caught}/20`);
});

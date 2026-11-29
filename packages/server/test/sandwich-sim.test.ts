// 샌드위치 만들기를 봇 4명(2대2)으로 돌려 보는 테스트.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PartyState, Player } from "../src/rooms/schema.ts";
import { Sandwich } from "../src/minigames/sandwich.ts";

test("봇 2대2 샌드위치: 대부분 시간 안에 완성되고 결과는 팀전", () => {
  let done = 0;
  for (let k = 0; k < 10; k++) {
    const state = new PartyState();
    const ids = ["a", "b", "c", "d"];
    for (const id of ids) {
      const p = new Player();
      p.id = id;
      state.players.set(id, p);
    }
    let now = 1_000_000;
    const g = new Sandwich({ state, players: ids, bots: ids, teams: [["a", "d"], ["b", "c"]], now: () => now, sendTo: () => {} });
    g.setup();
    g.start();
    while (now - 1_000_000 < g.durationMs && !g.isFinished()) {
      g.botTick();
      g.tick(1000 / 30);
      now += 1000 / 30;
      // 재료는 언제나 바닥+손에 10개 안팎
      assert.ok(state.items.size >= 8 && state.items.size <= 14, `재료 수 ${state.items.size}`);
    }
    const r = g.result() as { kind: string; winner: unknown };
    assert.equal(r.kind, "teams");
    if (g.isFinished()) done++;
    console.log(`판 ${k}: ${((now - 1_000_000) / 1000).toFixed(0)}초, 승자 ${r.winner}, ${state.gameData.slice(0, 120)}`);
  }
  assert.ok(done >= 5, `완성된 판 ${done}/10`);
});

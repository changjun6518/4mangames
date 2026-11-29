// 기억력 O/X를 봇 4명으로 돌려보는 테스트.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeMemoryQuestions, makeMemoryScene, MEMORY, MEMORY_THEMES } from "@party/shared";
import { PartyState, Player } from "../src/rooms/schema.ts";
import { MemoryQuiz } from "../src/minigames/memory.ts";

test("문제는 4개, 서로 다르고, 같은 시드면 같은 그림/문제", () => {
  let trues = 0;
  const themes = new Set<string>();
  for (let seed = 1; seed <= 300; seed++) {
    themes.add(makeMemoryScene(seed).theme);
    const qs = makeMemoryQuestions(seed);
    assert.equal(qs.length, MEMORY.questions);
    assert.equal(new Set(qs.map((q) => q.text)).size, qs.length);
    assert.deepEqual(makeMemoryQuestions(seed), qs);
    assert.deepEqual(makeMemoryScene(seed), makeMemoryScene(seed));
    for (const q of qs) {
      assert.ok(!q.text.includes("NaN") && !q.text.includes("undefined"), q.text);
      if (q.answer) trues++;
    }
  }
  assert.equal(themes.size, MEMORY_THEMES.length, "모든 테마가 나옴");
  const ratio = trues / (300 * MEMORY.questions);
  console.log(`O 비율 ${(ratio * 100).toFixed(0)}%`);
  assert.ok(ratio > 0.3 && ratio < 0.7);
});

test("봇 4명 기억력 O/X: 끝나고 맞힌 개수로 순위", () => {
  const state = new PartyState();
  const ids = ["a", "b", "c", "d"];
  for (const id of ids) {
    const p = new Player();
    p.id = id;
    state.players.set(id, p);
  }
  let now = 1_000_000;
  const g = new MemoryQuiz({ state, players: ids, bots: ids, now: () => now, sendTo: () => {} });
  g.setup();
  g.start();
  while (now - 1_000_000 < g.durationMs && !g.isFinished()) {
    g.botTick();
    g.tick(1000 / 30);
    now += 1000 / 30;
  }
  assert.ok(g.isFinished());
  const r = g.result() as { kind: string; ranking: string[][] };
  assert.equal(r.kind, "ffa");
  assert.equal(r.ranking.flat().length, 4);
  const vals = ids.map((id) => state.players.get(id)!.value);
  console.log("맞힌 개수", vals.join(","));
  assert.ok(vals.some((v) => v > 0));
});

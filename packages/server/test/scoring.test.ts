import { test } from "node:test";
import assert from "node:assert/strict";
import { pointsForRound, rankStandings, roundTopIds } from "../src/core/scoring.ts";
import { assignTeams, buildSchedule, pickSolo } from "../src/core/schedule.ts";

test("개인전 1~4등 = 5/3/2/1", () => {
  assert.deepEqual(pointsForRound({ kind: "ffa", ranking: [["a"], ["b"], ["c"], ["d"]] }), { a: 5, b: 3, c: 2, d: 1 });
});

test("개인전 공동 순위는 해당 순위 점수를 각자, 다음은 건너뜀", () => {
  assert.deepEqual(pointsForRound({ kind: "ffa", ranking: [["a", "b"], ["c"], ["d"]] }), { a: 5, b: 5, c: 2, d: 1 });
  assert.deepEqual(pointsForRound({ kind: "ffa", ranking: [["a"], ["b", "c", "d"]] }), { a: 5, b: 3, c: 3, d: 3 });
});

test("2대2 승 4 / 패 1 / 무 2", () => {
  const teams: [string[], string[]] = [["a", "d"], ["b", "c"]];
  assert.deepEqual(pointsForRound({ kind: "teams", teams, winner: 1 }), { a: 1, d: 1, b: 4, c: 4 });
  assert.deepEqual(pointsForRound({ kind: "teams", teams, winner: "draw" }), { a: 2, d: 2, b: 2, c: 2 });
});

test("1대3 혼자 승 7/1, 세 명 승 0/3", () => {
  const base = { kind: "solo" as const, solo: "d", trio: ["a", "b", "c"] };
  assert.deepEqual(pointsForRound({ ...base, soloWins: true }), { d: 7, a: 1, b: 1, c: 1 });
  assert.deepEqual(pointsForRound({ ...base, soloWins: false }), { d: 0, a: 3, b: 3, c: 3 });
});

test("마지막 판 2배", () => {
  assert.deepEqual(pointsForRound({ kind: "ffa", ranking: [["a"], ["b"]] }, true), { a: 10, b: 6 });
});

test("최종 순위: 총점 → 1등 횟수 → 마지막 판 점수", () => {
  const r = rankStandings([
    { id: "a", total: 20, firsts: 1, lastRound: 3, joinOrder: 0 },
    { id: "b", total: 20, firsts: 2, lastRound: 1, joinOrder: 1 },
    { id: "c", total: 25, firsts: 0, lastRound: 1, joinOrder: 2 },
    { id: "d", total: 20, firsts: 1, lastRound: 5, joinOrder: 3 },
  ]);
  assert.deepEqual(r, [
    { id: "c", rank: 1 },
    { id: "b", rank: 2 },
    { id: "d", rank: 3 },
    { id: "a", rank: 4 },
  ]);
});

test("완전 동점은 공동 순위", () => {
  const r = rankStandings([
    { id: "a", total: 10, firsts: 1, lastRound: 2, joinOrder: 0 },
    { id: "b", total: 10, firsts: 1, lastRound: 2, joinOrder: 1 },
    { id: "c", total: 5, firsts: 0, lastRound: 1, joinOrder: 2 },
  ]);
  assert.deepEqual(r.map((x) => x.rank), [1, 1, 3]);
});

test("판 1위 = 그 판 최고 점수", () => {
  assert.deepEqual(roundTopIds({ a: 4, b: 4, c: 1 }).sort(), ["a", "b"]);
  assert.deepEqual(roundTopIds({ a: 0, b: 0 }), []);
});

test("2대2 팀 배정: 1위+4위 대 2위+3위", () => {
  assert.deepEqual(assignTeams(["p1", "p2", "p3", "p4"]), [["p1", "p4"], ["p2", "p3"]]);
  assert.deepEqual(assignTeams(["p1", "p2"]), [["p1"], ["p2"]]);
});

test("1대3 혼자: 최하위, 직전 혼자는 제외", () => {
  assert.equal(pickSolo(["p1", "p2", "p3", "p4"], null), "p4");
  assert.equal(pickSolo(["p1", "p2", "p3", "p4"], "p4"), "p3");
});

test("판 순서: 판 수만큼, 연속 중복 없음, 골고루", () => {
  for (let seed = 0; seed < 200; seed++) {
    let s = seed + 1;
    const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const sched = buildSchedule(["x", "y", "z"], 15, rng);
    assert.equal(sched.length, 15);
    for (let i = 1; i < sched.length; i++) assert.notEqual(sched[i], sched[i - 1]);
    for (const id of ["x", "y", "z"]) assert.equal(sched.filter((g) => g === id).length, 5);
  }
  assert.deepEqual(buildSchedule(["only"], 3), ["only", "only", "only"]);
});

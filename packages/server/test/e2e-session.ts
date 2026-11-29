// 실제 서버에 가짜 폰 4대를 붙여 5판짜리 세션을 끝까지 돌려보는 스크립트.
// 서버를 켠 상태에서: npm run e2e  (기본 http://localhost:2567)
import { Client, type Room } from "colyseus.js";

const URL = process.env.SERVER_URL ?? "http://localhost:2567";

function waitFor(room: Room, pred: (s: any) => boolean, timeoutMs = 60000): Promise<any> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("시간 초과")), timeoutMs);
    const check = (s: any) => {
      if (pred(s)) {
        clearTimeout(t);
        resolve(s);
      }
    };
    room.onStateChange(check);
    check(room.state);
  });
}

async function main() {
  const c = new Client(URL);
  const host = await c.create("party", { nickname: "호스트" });
  await waitFor(host, (s) => s.code);
  const code = host.roomId;
  console.log("방 코드:", code);

  const others: Room[] = [];
  for (const n of ["둘", "셋", "넷"]) others.push(await new Client(URL).joinById(code, { nickname: n }));
  const all = [host, ...others];
  await waitFor(host, (s) => s.players.size === 4);

  // 5번째 입장은 거절돼야 함
  try {
    await new Client(URL).joinById(code, { nickname: "다섯" });
    throw new Error("5번째가 들어옴");
  } catch (e: any) {
    if (e.message === "5번째가 들어옴") throw e;
    console.log("5번째 입장 거절 OK:", e.message);
  }

  host.send("settings", { randomGames: false, minigames: ["sumo"] });
  await waitFor(host, (s) => s.settings.minigames.length === 1);
  host.send("settings", { minigames: ["sumo", "dodge"] });
  await waitFor(host, (s) => s.settings.minigames.length === 2);
  host.send("settings", { rounds: 5, randomGames: true, doubleLast: true });
  // 랜덤이면 전체 미니게임 (레이스 포함)
  for (const r of others) r.send("ready", { ready: true });
  await waitFor(host, (s) => [...s.players.values()].filter((p: any) => !p.isHost).every((p: any) => p.ready));
  host.send("start", {});

  // 플레이 중이면 아무렇게나 움직이고 가끔 탭
  const timers = all.map((r, i) =>
    setInterval(() => {
      if (r.state.phase === "practice") {
        const me = [...r.state.players.values()].find((p: any) => p.sid === r.sessionId);
        if (me && !me.practiceReady) r.send("practiceReady", { ready: true });
        return;
      }
      if (r.state.phase !== "playing") return;
      const a = Math.random() * Math.PI * 2;
      r.send("move", { x: Math.cos(a), z: Math.sin(a) });
      if (Math.random() < 0.1) r.send("action", { kind: Math.random() < 0.5 ? "a" : "b" });
      if (r.state.cue === "flash" || Math.random() < 0.02) r.send("tap", { at: Date.now() });
    }, 120 + i * 30),
  );

  let lastRound = 0;
  host.onStateChange((s: any) => {
    if (s.phase === "roundResult" && s.round !== lastRound) {
      lastRound = s.round;
      const rows = [...s.players.values()].map((p: any) => `${p.nickname}(${p.value})+${p.roundPoints}=${p.total}`).join("  ");
      console.log(`${s.round}/${s.totalRounds}판 ${s.gameId}${s.doubleRound ? " (2배)" : ""}: ${rows}`);
    }
  });

  const final = await waitFor(host, (s) => s.phase === "final", 5 * 60000);
  timers.forEach(clearInterval);
  const ranking = [...final.ranking].map((id: string) => final.players.get(id));
  console.log("\n최종 순위");
  for (const p of ranking) console.log(`  ${p.rank}위 ${p.nickname} ${p.total}점 (1등 ${p.firsts}번)`);

  // 검증: 순위가 총점 내림차순인지
  for (let i = 1; i < ranking.length; i++) {
    if (ranking[i - 1].total < ranking[i].total) throw new Error("순위가 총점 순서가 아님");
  }
  if (ranking.length !== 4) throw new Error("최종 순위 인원이 4명이 아님");

  host.send("backToLobby", {});
  await waitFor(host, (s) => s.phase === "lobby");
  console.log("\n로비 복귀 OK. 통과!");
  await Promise.all(all.map((r) => r.leave(true)));
  process.exit(0);
}

main().catch((e) => {
  console.error("실패:", e);
  process.exit(1);
});

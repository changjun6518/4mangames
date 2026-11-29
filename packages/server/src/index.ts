// 서버 하나가 Colyseus(WebSocket + 매치메이킹)와 빌드된 클라이언트 정적 파일을 같이 서빙합니다.
import http from "node:http";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server, matchMaker } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ROOM_NAME, normalizeCode } from "@party/shared";
import { PartyRoom } from "./rooms/PartyRoom.ts";
import { HubRoom } from "./rooms/HubRoom.ts";

const PORT = Number(process.env.PORT ?? 2567);
const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, "../../client/dist");

const app = express();
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

/** 방 코드가 살아 있는지 확인 (입장 화면에서 사용) */
app.get("/api/rooms/:code", async (req, res) => {
  const code = normalizeCode(req.params.code);
  const rooms = await matchMaker.query({ name: ROOM_NAME, roomId: code });
  const room = rooms[0];
  res.json({ exists: !!room, locked: room?.locked ?? false, clients: room?.clients ?? 0 });
});

const hasClientBuild = fs.existsSync(path.join(clientDist, "index.html"));
if (hasClientBuild) {
  app.use(express.static(clientDist));
  // /r/KXQM 같은 방 링크도 같은 페이지를 돌려줌
  app.get(/^\/r\/[A-Za-z]{4}\/?$/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

const server = http.createServer(app);
const transport = new WebSocketTransport({ server });
// 테스트용: SIM_LATENCY=150 처럼 주면 네트워크 지연을 흉내 냄 (먼 서버에서의 손맛 확인)
if (process.env.SIM_LATENCY) transport.simulateLatency(Number(process.env.SIM_LATENCY));
const gameServer = new Server({ transport, greet: false });
gameServer.define(ROOM_NAME, PartyRoom);
gameServer.define("hub", HubRoom);

gameServer.listen(PORT, "0.0.0.0").then(async () => {
  // 로비(방 목록/접속자)는 서버에 하나만, 항상 켜 둠
  await matchMaker.createRoom("hub", {});
  const lan = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal && !i.address.startsWith("169.254."))
    .map((i) => i!.address);
  console.log(`\n파티 서버 실행 중 (포트 ${PORT})`);
  if (hasClientBuild) {
    console.log("같은 와이파이의 폰에서 아래 주소 중 하나를 여세요:");
    for (const ip of lan) console.log(`  http://${ip}:${PORT}`);
  } else {
    console.log("클라이언트 빌드가 없어서 API만 서빙합니다. 개발 중이면 Vite 주소(5173)를 여세요.");
  }
});

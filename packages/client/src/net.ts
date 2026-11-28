// Colyseus 연결, 재접속, 서버 시계 맞추기.
import { Client, type Room } from "colyseus.js";
import { RECONNECT_SECONDS, ROOM_NAME, type ClientMessages, type JoinOptions } from "@party/shared";

// 개발 중(Vite 5173)에는 같은 컴퓨터의 2567 포트 서버로, 빌드 후에는 같은 주소로 접속
const endpoint = import.meta.env.DEV ? `${location.protocol}//${location.hostname}:2567` : location.origin;
export const client = new Client(endpoint);

const SESSION_KEY = "party.session";

interface SavedSession {
  roomId: string;
  token: string;
}

export function saveSession(room: Room) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ roomId: room.roomId, token: room.reconnectionToken }));
}

export function loadSession(): SavedSession | null {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function createRoom(opts: JoinOptions) {
  return client.create(ROOM_NAME, opts);
}

export function joinRoom(code: string, opts: JoinOptions) {
  return client.joinById(code, opts);
}

export function reconnect(token: string) {
  return client.reconnect(token);
}

/** 끊겼을 때 30초 동안 2초마다 재접속 시도 */
export async function reconnectLoop(token: string, onTry?: (left: number) => void): Promise<Room | null> {
  const until = Date.now() + RECONNECT_SECONDS * 1000;
  while (Date.now() < until) {
    onTry?.(Math.ceil((until - Date.now()) / 1000));
    try {
      return await client.reconnect(token);
    } catch {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  return null;
}

export function send<K extends keyof ClientMessages>(room: Room, type: K, msg: ClientMessages[K]) {
  room.send(type, msg);
}

/** 서버 시계 - 내 시계 (ms). ping 몇 번으로 왕복이 가장 짧은 값 사용 */
export class ServerClock {
  offset = 0;
  private best = Infinity;

  attach(room: Room) {
    this.best = Infinity;
    room.onMessage("pong", (msg: { t: number; server: number }) => {
      const now = Date.now();
      const rtt = now - msg.t;
      if (rtt < this.best) {
        this.best = rtt;
        this.offset = msg.server - (msg.t + rtt / 2);
      }
    });
    let n = 0;
    const ping = () => {
      room.send("ping", { t: Date.now() });
      if (++n < 5) setTimeout(ping, 300);
    };
    ping();
  }

  now() {
    return Date.now() + this.offset;
  }
}

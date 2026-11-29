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

export function createRoom(opts: JoinOptions & { roomName?: string }) {
  return client.create(ROOM_NAME, opts);
}

/** 로비(접속자 + 방 목록) 입장 */
export function joinHub(nickname: string) {
  return client.joinOrCreate("hub", { nickname });
}

export function joinRoom(code: string, opts: JoinOptions) {
  return client.joinById(code, opts);
}

export function reconnect(token: string) {
  return attempt(token);
}

let wake: (() => void) | null = null;

/** 기다리는 중인 재접속 시도를 바로 실행 (화면으로 돌아왔을 때) */
export function wakeReconnect() {
  wake?.();
}

/** 재접속 한 번 시도. 앱 전환 중엔 응답 없이 멈출 수 있어서 시간 제한을 둠 */
const ATTEMPT_TIMEOUT_MS = 6000;
let latecomer: ((room: Room) => void) | null = null;

/** 시간 초과로 포기한 시도가 나중에 성공했을 때 받을 곳 (없으면 그 연결은 닫음) */
export function onLateReconnect(fn: ((room: Room) => void) | null) {
  latecomer = fn;
}

function attempt(token: string): Promise<Room> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      reject(new Error("timeout"));
    }, ATTEMPT_TIMEOUT_MS);
    client.reconnect(token).then(
      (room) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(room);
        } else if (latecomer) latecomer(room);
        else room.connection.close();
      },
      (e) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(e);
        }
      },
    );
  });
}

/** 끊겼을 때 자리 유지 시간 동안 1.5초마다 재접속 시도 */
export async function reconnectLoop(
  token: string,
  onTry?: (left: number) => void,
  stop?: () => boolean,
): Promise<Room | null> {
  const until = Date.now() + RECONNECT_SECONDS * 1000;
  while (Date.now() < until && !stop?.()) {
    onTry?.(Math.ceil((until - Date.now()) / 1000));
    try {
      return await attempt(token);
    } catch {
      await new Promise<void>((r) => {
        wake = r;
        setTimeout(r, 1500);
      });
      wake = null;
    }
  }
  return null;
}

/** 소켓이 실제로 열려 있는지 */
export function isSocketOpen(room: Room) {
  return (room.connection as unknown as { isOpen?: boolean }).isOpen !== false;
}

/** 죽은 연결을 끊어서 재접속 흐름을 타게 함 */
export function dropConnection(room: Room) {
  try {
    room.connection.close();
  } catch {
    /* 이미 닫힘 */
  }
}

export function send<K extends keyof ClientMessages>(room: Room, type: K, msg: ClientMessages[K]) {
  room.send(type, msg);
}

/** 서버 시계 - 내 시계 (ms). ping 몇 번으로 왕복이 가장 짧은 값 사용 */
export class ServerClock {
  offset = 0;
  /** 가장 짧았던 왕복 시간(ms) */
  rtt = 100;
  /** 마지막으로 pong을 받은 시각 (연결 살아 있는지 확인용) */
  lastPong = 0;
  private best = Infinity;

  attach(room: Room) {
    this.best = Infinity;
    room.onMessage("pong", (msg: { t: number; server: number }) => {
      const now = Date.now();
      this.lastPong = now;
      const rtt = now - msg.t;
      if (rtt < this.best) {
        this.best = rtt;
        this.rtt = rtt;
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

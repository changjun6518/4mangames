// 간단한 채팅: 방(로비 또는 대기실) 단위로 브로드캐스트, 최근 30개 기억해서 새로 들어온 사람에게 보내 줌.
import type { Client, Room } from "@colyseus/core";

export interface ChatLine {
  from: string;
  text: string;
  at: number;
  /** 시스템 안내 (입장/퇴장 등) */
  system?: boolean;
}

const MAX_LEN = 100;
const HISTORY = 30;
const MIN_GAP_MS = 400;

export class Chat {
  private lines: ChatLine[] = [];
  private lastAt = new Map<string, number>();

  constructor(private room: Room) {}

  /** 새로 들어온 사람에게 지난 대화 */
  sendHistory(client: Client) {
    client.send("chatHistory", this.lines);
  }

  post(client: Client, from: string, raw: unknown) {
    const text = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_LEN);
    if (!text) return;
    const now = Date.now();
    if (now - (this.lastAt.get(client.sessionId) ?? 0) < MIN_GAP_MS) return; // 도배 방지
    this.lastAt.set(client.sessionId, now);
    this.push({ from, text, at: now });
  }

  system(text: string) {
    this.push({ from: "", text, at: Date.now(), system: true });
  }

  private push(line: ChatLine) {
    this.lines.push(line);
    if (this.lines.length > HISTORY) this.lines.shift();
    this.room.broadcast("chat", line);
  }
}

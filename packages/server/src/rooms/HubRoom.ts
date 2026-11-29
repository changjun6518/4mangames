// 로비(허브): 닉네임으로 들어온 사람들과 방 목록을 실시간으로 보여 주는 방. 서버에 하나만 있음.
// 사람 상태: lobby(로비에 있음) / room(방에서 대기 중) / game(게임 중) / away(방에 자리는 있는데 연결 끊김)
import { Room, type Client } from "@colyseus/core";
import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";
import { MAX_PLAYERS, sanitizeNickname } from "@party/shared";
import { listRooms, onRoomsChanged } from "../core/registry.ts";
import { Chat } from "../core/chat.ts";

export class HubPerson extends Schema {
  @type("string") nickname = "";
  /** lobby | room | game | away */
  @type("string") status = "lobby";
  @type("string") roomCode = "";
  @type("string") roomName = "";
}

export class HubRoomInfo extends Schema {
  @type("string") code = "";
  @type("string") name = "";
  @type("string") host = "";
  /** lobby(대기 중) 또는 게임 중 단계 */
  @type("string") phase = "lobby";
  @type("uint8") count = 0;
  @type("uint8") max = MAX_PLAYERS;
  @type(["string"]) players = new ArraySchema<string>();
}

export class HubState extends Schema {
  @type({ map: HubPerson }) people = new MapSchema<HubPerson>();
  @type({ map: HubRoomInfo }) rooms = new MapSchema<HubRoomInfo>();
}

export class HubRoom extends Room<HubState> {
  /** 로비에 접속한 연결 → 닉네임 */
  private names = new Map<string, string>();
  private off: (() => void) | null = null;
  private chat!: Chat;

  onCreate() {
    this.autoDispose = false;
    this.maxClients = 500;
    this.setState(new HubState());
    this.chat = new Chat(this);
    this.onMessage("chat", (client, msg: { text?: string }) => this.chat.post(client, this.names.get(client.sessionId) ?? "?", msg?.text));
    this.off = onRoomsChanged(() => this.refresh());
    this.onMessage("setName", (client, msg: { nickname?: string }) => {
      this.names.set(client.sessionId, sanitizeNickname(msg?.nickname));
      this.refresh();
    });
    this.refresh();
  }

  onJoin(client: Client, options: { nickname?: string }) {
    this.names.set(client.sessionId, sanitizeNickname(options?.nickname));
    this.chat.sendHistory(client);
    this.refresh();
  }

  onLeave(client: Client) {
    this.names.delete(client.sessionId);
    this.refresh();
  }

  onDispose() {
    this.off?.();
  }

  /** 방 목록과 사람 목록을 다시 계산 */
  private refresh() {
    const rooms = listRooms();
    // 방 목록
    const seen = new Set<string>();
    for (const r of rooms) {
      seen.add(r.code);
      let info = this.state.rooms.get(r.code);
      if (!info) {
        info = new HubRoomInfo();
        info.code = r.code;
        this.state.rooms.set(r.code, info);
      }
      info.name = r.name;
      info.host = r.host;
      info.phase = r.phase;
      info.count = r.players.length;
      const names = r.players.map((p) => p.nickname + (p.isBot ? " (봇)" : ""));
      if (info.players.join("|") !== names.join("|")) {
        info.players.clear();
        info.players.push(...names);
      }
    }
    for (const code of [...this.state.rooms.keys()]) if (!seen.has(code)) this.state.rooms.delete(code);

    // 사람 목록: 방에 있는 사람 먼저, 그다음 로비에 있는 사람
    const people = new Map<string, { status: string; roomCode: string; roomName: string }>();
    for (const r of rooms) {
      for (const p of r.players) {
        if (p.isBot) continue;
        const status = !p.connected ? "away" : r.phase === "lobby" ? "room" : "game";
        people.set(p.nickname, { status, roomCode: r.code, roomName: r.name });
      }
    }
    for (const nick of this.names.values()) {
      if (!people.has(nick)) people.set(nick, { status: "lobby", roomCode: "", roomName: "" });
      else if (people.get(nick)!.status === "away") {
        // 방에서는 끊겼지만 로비에는 있음 → 로비로 표시하되 방 정보는 남김 (돌아가기 버튼용)
        people.get(nick)!.status = "lobby";
      }
    }
    for (const [nick, v] of people) {
      let p = this.state.people.get(nick);
      if (!p) {
        p = new HubPerson();
        p.nickname = nick;
        this.state.people.set(nick, p);
      }
      p.status = v.status;
      p.roomCode = v.roomCode;
      p.roomName = v.roomName;
    }
    for (const nick of [...this.state.people.keys()]) if (!people.has(nick)) this.state.people.delete(nick);
  }
}

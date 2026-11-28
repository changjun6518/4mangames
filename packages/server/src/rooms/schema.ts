// 방 상태. Colyseus가 바뀐 부분만 모든 폰에 자동으로 보냅니다.
import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";

export class Player extends Schema {
  @type("string") id = "";
  @type("string") nickname = "";
  @type("uint8") color = 0;
  @type("boolean") ready = false;
  @type("boolean") isHost = false;
  @type("boolean") connected = true;
  @type("boolean") isBot = false;
  @type("uint16") joinOrder = 0;

  // 세션 점수
  @type("uint16") total = 0;
  @type("uint8") firsts = 0;
  @type("uint8") lastRound = 0;
  /** 방금 끝난 판에서 받은 점수 */
  @type("uint8") roundPoints = 0;
  /** 최종 순위 (공동 순위 포함), 0 = 아직 없음 */
  @type("uint8") rank = 0;

  // 이번 판 역할
  /** 2대2 팀 번호, -1 = 없음 */
  @type("int8") team = -1;
  /** "" | "solo" | "trio" */
  @type("string") role = "";
  /** 미니게임 표시값 (더미: 탭 수) */
  @type("uint16") value = 0;
}

export class Settings extends Schema {
  @type("uint8") rounds = 5;
  @type("boolean") randomGames = true;
  @type(["string"]) minigames = new ArraySchema<string>();
  @type("boolean") doubleLast = true;
}

export class PartyState extends Schema {
  @type("string") code = "";
  /** lobby | intro | countdown | playing | roundResult | final */
  @type("string") phase = "lobby";
  @type("string") hostId = "";
  @type({ map: Player }) players = new MapSchema<Player>();
  @type(Settings) settings = new Settings();

  /** 1부터 시작하는 현재 판 번호 */
  @type("uint8") round = 0;
  @type("uint8") totalRounds = 0;
  @type("string") gameId = "";
  @type("boolean") doubleRound = false;
  /** 현재 단계가 끝나는 서버 시각(ms) */
  @type("float64") phaseEndsAt = 0;

  /** 미니게임 공통 표시 */
  @type("string") gameText = "";
  @type("uint16") gameGoal = 0;

  /** 최종 결과 순서 (player id) */
  @type(["string"]) ranking = new ArraySchema<string>();
}

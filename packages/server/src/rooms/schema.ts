// 방 상태. Colyseus가 바뀐 부분만 모든 폰에 자동으로 보냅니다.
import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";

export class Player extends Schema {
  @type("string") id = "";
  /** 지금 이 플레이어를 조종하는 연결의 sessionId (재접속/같은 닉네임 복귀 시 바뀜, id는 그대로) */
  @type("string") sid = "";
  @type("string") nickname = "";
  @type("uint8") color = 0;
  @type("boolean") ready = false;
  /** 연습 라운지에서 준비완료 눌렀는지 */
  @type("boolean") practiceReady = false;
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
  /** 미니게임 점수 표시값 (코인 수, 라운드 점수 등) */
  @type("uint16") value = 0;

  // 경기장 위치 (움직이는 미니게임)
  @type("float32") x = 0;
  /** 높이 (점프, 낙하) */
  @type("float32") y = 0;
  @type("float32") z = 0;
  /** 바라보는 방향 (라디안, +z 기준) */
  @type("float32") rot = 0;
  @type("boolean") stun = false;
  /** 미니게임별 짧은 상태 표시 (예: "early", "tapped") */
  @type("string") flag = "";
  /** 반응 시간 등 ms 값 */
  @type("uint16") react = 0;
}

/** 경기장 위 물건 (코인, 폭탄 등) */
export class Item extends Schema {
  @type("string") kind = "";
  @type("float32") x = 0;
  @type("float32") y = 0;
  @type("float32") z = 0;
}

export class Settings extends Schema {
  @type("uint8") rounds = 5;
  @type("boolean") randomGames = true;
  @type(["string"]) minigames = new ArraySchema<string>();
  @type("boolean") doubleLast = true;
}

export class PartyState extends Schema {
  @type("string") code = "";
  /** 방 이름 (안 정하면 자동으로 지어 줌) */
  @type("string") name = "";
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
  @type({ map: Item }) items = new MapSchema<Item>();
  /** 미니게임 신호 (예: 번개 반응의 "wait" | "thunder" | "flash" | "result") */
  @type("string") cue = "";
  /** cue가 바뀔 때마다 1 증가 (같은 cue가 반복돼도 클라가 효과를 다시 냄) */
  @type("uint16") cueSeq = 0;
  /** 미니게임이 한 번만 보내는 큰 데이터 (예: 레이스 코스 JSON) */
  @type("string") gameData = "";
  /** 미니게임 시간 기준점 (서버 ms). 움직이는 장애물은 이 시각부터의 경과 시간으로 계산 */
  @type("float64") gameT0 = 0;

  /** 최종 결과 순서 (player id) */
  @type(["string"]) ranking = new ArraySchema<string>();
}

// 서버 안의 방 현황판. 각 방(PartyRoom)이 자기 상태를 알리고, 로비(HubRoom)가 이걸 보고 목록을 보여 줌.
// 서버 프로세스가 하나라서 메모리로 충분.

export interface RoomSummary {
  code: string;
  name: string;
  host: string;
  phase: string;
  players: { nickname: string; connected: boolean; isBot: boolean }[];
}

const rooms = new Map<string, RoomSummary>();
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function reportRoom(r: RoomSummary) {
  const prev = rooms.get(r.code);
  // 바뀐 게 없으면 알리지 않음
  if (prev && JSON.stringify(prev) === JSON.stringify(r)) return;
  rooms.set(r.code, r);
  notify();
}

export function removeRoom(code: string) {
  if (rooms.delete(code)) notify();
}

export function listRooms(): RoomSummary[] {
  return [...rooms.values()];
}

export function onRoomsChanged(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// 방 이름 자동 생성
const ADJ = ["신나는", "졸린", "배고픈", "용감한", "수상한", "반짝이는", "느긋한", "빠른", "말랑한", "시끄러운", "부끄러운", "튼튼한"];
const NOUN = ["펭귄", "고양이", "너구리", "곰돌이", "오리", "햄스터", "판다", "다람쥐", "강아지", "부엉이", "수달", "토끼"];

export function randomRoomName() {
  const a = ADJ[Math.floor(Math.random() * ADJ.length)];
  const n = NOUN[Math.floor(Math.random() * NOUN.length)];
  return `${a} ${n}방`;
}

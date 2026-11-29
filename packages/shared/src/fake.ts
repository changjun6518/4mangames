// 가짜 찾기 - 서버와 클라가 같이 쓰는 값.

export const FAKE = {
  /** 비밀 지시를 보는 시간, 움직이는 시간, 투표 시간, 결과 공개 시간 (ms) */
  briefMs: 4500,
  moveMs: 15000,
  voteMs: 12000,
  revealMs: 5000,
  padRadius: 1.4,
};

/** 색 발판 4개: 위치와 색 */
export const FAKE_PADS = [
  { name: "빨강", hex: "#ff4d5e", x: 0, z: -3.6 },
  { name: "파랑", hex: "#3d8bff", x: 3.6, z: 0 },
  { name: "초록", hex: "#2ec27e", x: 0, z: 3.6 },
  { name: "노랑", hex: "#ffc93c", x: -3.6, z: 0 },
];

/** 결과 공개 때 보내는 정보 (state.gameData에 JSON) */
export interface FakeReveal {
  fake: string;
  color: number;
  votes: Record<string, string>;
  caught: boolean;
}

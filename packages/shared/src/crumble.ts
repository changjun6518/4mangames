// 무너지는 바닥 - 서버와 클라가 같이 쓰는 값.
// 타일 상태는 state.gameData에 문자열로 보냄: 칸마다 '0' 멀쩡, '1' 금 감(한 번 밟힘), '2' 흔들림(곧 떨어짐), '3' 떨어짐.
// 타일은 두 번째로 밟히면 흔들리다 떨어짐.

export const CRUMBLE = {
  /** 한 변의 타일 수 */
  n: 10,
  /** 타일 한 변 길이 (m) */
  size: 1.25,
  /** 밟은 뒤 떨어지기까지 (ms) */
  fallDelayMs: 800,
};

/** 타일 (i, j)의 중심 좌표 */
export function crumbleTileCenter(i: number, j: number) {
  const half = ((CRUMBLE.n - 1) * CRUMBLE.size) / 2;
  return { x: i * CRUMBLE.size - half, z: j * CRUMBLE.size - half };
}

/** 좌표 (x, z)가 어느 타일 위인지. 바깥이면 null */
export function crumbleTileAt(x: number, z: number): { i: number; j: number } | null {
  const half = (CRUMBLE.n * CRUMBLE.size) / 2;
  const i = Math.floor((x + half) / CRUMBLE.size);
  const j = Math.floor((z + half) / CRUMBLE.size);
  if (i < 0 || j < 0 || i >= CRUMBLE.n || j >= CRUMBLE.n) return null;
  return { i, j };
}

// 밀어내기 아레나: 서버(판정)와 클라(그리기)가 같이 쓰는 값.
// 바닥 반지름은 시작 후 경과 시간만으로 정해져서 따로 동기화하지 않습니다.

export const SUMO = {
  /** 처음 바닥 반지름 */
  radiusStart: 7,
  /** 마지막까지 남는 바닥 반지름 */
  radiusEnd: 2.2,
  /** 이 시간(초)까지는 줄지 않음 */
  shrinkDelay: 6,
  /** 이 시간(초)에 최소 크기 */
  shrinkEnd: 46,
  /** 타일 고리 수, 고리당 칸 수 (그리기용) */
  rings: 7,
  segments: 28,
  /** 무너지기 전 경고 시간(초) */
  warnSec: 2,
};

export function sumoRadius(t: number): number {
  if (t <= SUMO.shrinkDelay) return SUMO.radiusStart;
  const k = Math.min(1, (t - SUMO.shrinkDelay) / (SUMO.shrinkEnd - SUMO.shrinkDelay));
  // 처음엔 천천히, 갈수록 빨리
  const e = k * k * (3 - 2 * k);
  return SUMO.radiusStart + (SUMO.radiusEnd - SUMO.radiusStart) * e;
}

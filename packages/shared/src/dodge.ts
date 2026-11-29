// 굴러온다! (장애물 피하기) - 서버와 클라가 같이 쓰는 값.
// 좌표: 장애물은 앞쪽(-z)에서 떨어져 뒤쪽(+z)으로 굴러옴. 바닥은 x ∈ [-W/2, W/2], z ∈ [front, back].

export const DODGE = {
  width: 10,
  front: -8,
  back: 6,
  /** 장애물이 떨어지는 줄 (앞쪽 끝 근처) */
  dropZ: -7,
  dropHeight: 7,
  /** 바위 반지름, 통나무 반지름, 벽 두께/높이, 벽 틈 너비 */
  boulderR: 0.8,
  logR: 0.35,
  wallD: 0.6,
  wallH: 1.7,
  gapW: 2.4,
  /** 뒤쪽 레이저 톱날 줄 위치 (닿으면 탈락) */
  sawZ: 4.6,
  /** 톱날이 바닥에서 솟아오르는 시간(초) */
  sawRiseSec: 1.5,
  /** 바닥이 뒤로 흐르는 속도 (m/s): 시작 → 최대, 최대에 닿는 시간(초) */
  conveyorStart: 1.1,
  conveyorEnd: 3,
  conveyorRampSec: 45,
};

/** 시작 후 t초의 바닥 흐름 속도 */
export function conveyorSpeed(t: number): number {
  const k = Math.max(0, Math.min(1, t / DODGE.conveyorRampSec));
  return DODGE.conveyorStart + (DODGE.conveyorEnd - DODGE.conveyorStart) * k;
}

/** 시작 후 t초까지 바닥이 흘러간 거리 (바닥 무늬 그리기용) */
export function conveyorDistance(t: number): number {
  if (t <= 0) return 0;
  const T = DODGE.conveyorRampSec;
  const a = (DODGE.conveyorEnd - DODGE.conveyorStart) / T;
  const r = Math.min(t, T);
  return DODGE.conveyorStart * r + (a * r * r) / 2 + DODGE.conveyorEnd * Math.max(0, t - T);
}

/**
 * 장애물 종류는 Item.kind 문자열에 넣어 보냄:
 *  "boulder"           굴러오는 큰 공 (못 넘음, 옆으로 피하기)
 *  "log:<길이>"         바닥을 굴러오는 통나무 (점프로 넘기)
 *  "wall:<틈 x 위치>"   코스 폭 전체를 막는 벽, 틈 하나 (틈으로 빠져나가기)
 */
export function parseDodgeKind(kind: string): { type: "boulder" | "log" | "wall"; param: number } {
  const [type, p] = kind.split(":");
  return { type: type as "boulder" | "log" | "wall", param: Number(p ?? 0) };
}

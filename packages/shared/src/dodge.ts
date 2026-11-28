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
};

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

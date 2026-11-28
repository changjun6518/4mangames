# 파티 게임 (4인 모바일 웹 미니게임)

친구 4명이 폰 브라우저에서 방 코드/링크로 들어와 미니게임 여러 판을 하고 점수를 합산해 최종 순위를 냅니다.
기획서: https://claude.ai/artifact/T4dnDb5XVNjFeWb7xYBLSF

## 원칙
- **게임 로직은 서버에서만.** 클라이언트는 입력을 보내고 상태를 그리기만 합니다. 점수, 순위, 판정은 클라에서 계산하지 않습니다.
- **미니게임 하나 = 서버 파일 하나 + 클라 씬 하나.** `packages/server/src/minigames/<id>.ts`에 `Minigame`을 상속해 만들고, `registry.ts`와 `packages/shared/src/index.ts`의 `MINIGAMES`에 한 줄씩 추가합니다.
- 미니게임은 `Minigame` 틀 밖의 코드(방, 점수, 다른 미니게임)를 건드리지 않습니다. 결과는 순위(개인전) 또는 이긴 쪽(2대2, 1대3)만 돌려주고, 점수 환산은 `core/scoring.ts` 한 곳에서 합니다.
- 미니게임은 30초 설명으로 이해되고 60초 안에 끝납니다. 특정 기존 게임의 미니게임을 그대로 옮기지 않습니다.
- 물리 엔진은 쓰지 않습니다. 판정은 바닥 평면 위 원과 원의 충돌로 충분합니다.

## 구조
- `packages/shared` 서버/클라 공통 상수, 미니게임 목록, 메시지 타입 (빌드 없이 TS 소스를 그대로 import)
- `packages/server` Node + Colyseus 0.16. `rooms/PartyRoom.ts`(로비, 설정, 판 진행), `core/`(점수, 판 순서, 팀 배정), `minigames/`
- `packages/client` Vite + three.js. `scene.ts`(3D), `ui/screens.ts`(HTML 화면), `net.ts`(연결, 재접속, 서버 시계)

## 명령
- `npm run dev` 서버(2567) + Vite(5173) 개발 모드
- `npm start` 클라 빌드 후 서버 하나로 서빙 (폰 테스트용, http://<PC IP>:2567)
- `npm test` 점수/배정 단위 테스트
- `npm run e2e` (서버 켠 상태) 가짜 폰 4대로 5판 세션을 끝까지 돌림
- `npm run typecheck`

## 주의
- Colyseus schema v3의 `ArraySchema.splice`는 삽입이 안 됩니다. 통째로 바꿀 때는 `clear()` 후 `push()`.
- Node 22 이상 필요.

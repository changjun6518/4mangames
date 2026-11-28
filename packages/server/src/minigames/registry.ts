// 미니게임 레지스트리. 새 미니게임은 파일 하나 만들고 여기에 한 줄 추가합니다.
// (shared의 MINIGAMES 목록에도 이름/모드/설명을 추가)
import type { Minigame, MinigameContext } from "./Minigame.ts";
import { Lightning } from "./lightning.ts";
import { CoinRain } from "./coin-rain.ts";
import { ObstacleRace } from "./obstacle-race.ts";

export const MINIGAME_FACTORIES: Record<string, (ctx: MinigameContext) => Minigame> = {
  lightning: (ctx) => new Lightning(ctx),
  "coin-rain": (ctx) => new CoinRain(ctx),
  "obstacle-race": (ctx) => new ObstacleRace(ctx),
};

// 미니게임 레지스트리. 새 미니게임은 파일 하나 만들고 여기에 한 줄 추가합니다.
// (shared의 MINIGAMES 목록에도 이름/모드/설명을 추가)
import type { Minigame, MinigameContext } from "./Minigame.ts";
import { TapRace } from "./tap-race.ts";
import { TeamTap } from "./team-tap.ts";
import { SoloTap } from "./solo-tap.ts";

export const MINIGAME_FACTORIES: Record<string, (ctx: MinigameContext) => Minigame> = {
  "tap-race": (ctx) => new TapRace(ctx),
  "team-tap": (ctx) => new TeamTap(ctx),
  "solo-tap": (ctx) => new SoloTap(ctx),
};

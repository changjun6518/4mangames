// 미니게임 레지스트리. 새 미니게임은 파일 하나 만들고 여기에 한 줄 추가합니다.
// (shared의 MINIGAMES 목록에도 이름/모드/설명을 추가)
import type { Minigame, MinigameContext } from "./Minigame.ts";
import { Sumo } from "./sumo.ts";
import { CrownGrab } from "./crown.ts";
import { BombPass } from "./bomb.ts";
import { Crumble } from "./crumble.ts";
import { FakeHunt } from "./fake.ts";
import { SnowFight } from "./snow.ts";
import { Dodge } from "./dodge.ts";
import { MemoryQuiz } from "./memory.ts";
import { Sandwich } from "./sandwich.ts";

export const MINIGAME_FACTORIES: Record<string, (ctx: MinigameContext) => Minigame> = {
  sumo: (ctx) => new Sumo(ctx),
  crown: (ctx) => new CrownGrab(ctx),
  bomb: (ctx) => new BombPass(ctx),
  crumble: (ctx) => new Crumble(ctx),
  fake: (ctx) => new FakeHunt(ctx),
  snow: (ctx) => new SnowFight(ctx),
  dodge: (ctx) => new Dodge(ctx),
  memory: (ctx) => new MemoryQuiz(ctx),
  sandwich: (ctx) => new Sandwich(ctx),
};

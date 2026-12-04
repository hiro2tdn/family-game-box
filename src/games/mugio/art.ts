/**
 * むぎおは踊るの絵（すべてオリジナル）。
 * むぎお・豆柴・マンチカンは家族のキャラクター（src/characters/）。
 */
import { CHARACTER_ICONS } from "../../characters";
import type { CardKind } from "./types";
import panda from "./art/panda.svg?url";
import fox from "./art/fox.svg?url";
import penguin from "./art/penguin.svg?url";
import bear from "./art/bear.svg?url";
import rabbit from "./art/rabbit.svg?url";
import hamster from "./art/hamster.svg?url";
import parakeet from "./art/parakeet.svg?url";
import turtle from "./art/turtle.svg?url";
import chick from "./art/chick.svg?url";
import start from "./art/cards/start.svg?url";
import found from "./art/cards/found.svg?url";
import sniff from "./art/cards/sniff.svg?url";
import sleep from "./art/cards/sleep.svg?url";
import ally from "./art/cards/ally.svg?url";
import trade from "./art/cards/trade.svg?url";
import pass from "./art/cards/pass.svg?url";
import lottery from "./art/cards/lottery.svg?url";
import peek from "./art/cards/peek.svg?url";
import secret from "./art/cards/secret.svg?url";
import nap from "./art/cards/nap.svg?url";

/** 人の絵（engine.ts の HUMAN_NAMES と同じ並び。豆柴・こねこは家族のキャラクター） */
export const HUMAN_ART = [CHARACTER_ICONS.mameshiba, CHARACTER_ICONS.munchkin, panda, fox, penguin, bear];

/** CPU の絵（呼び名は engine.ts の CPU_NAMES） */
export const CPU_ART: Record<string, string> = { うさぎ: rabbit, ハムスター: hamster, インコ: parakeet, カメ: turtle, ひよこ: chick };

/** カードの絵 */
export const CARD_ART: Record<CardKind, string> = {
  start,
  mugio: CHARACTER_ICONS.mugio,
  found,
  sniff,
  sleep,
  ally,
  trade,
  pass,
  lottery,
  peek,
  secret,
  nap,
};

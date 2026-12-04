/**
 * むぎおのおやつ探しの絵（すべてオリジナル）。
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
import bone from "./art/cards/bone.svg?url";
import cookie from "./art/cards/cookie.svg?url";
import jerky from "./art/cards/jerky.svg?url";
import feast from "./art/cards/feast.svg?url";
import crow from "./art/cards/crow.svg?url";
import bag from "./art/cards/bag.svg?url";
import back from "./art/cards/back.svg?url";

/** 人の絵（engine.ts の HUMAN_NAMES と同じ並び。豆柴・こねこは家族のキャラクター） */
export const HUMAN_ART = [CHARACTER_ICONS.mameshiba, CHARACTER_ICONS.munchkin, panda, fox, penguin, bear];

/** CPU の絵（呼び名は engine.ts の CPU_NAMES） */
export const CPU_ART: Record<string, string> = { うさぎ: rabbit, ハムスター: hamster, インコ: parakeet };

/** カードの絵 */
export const CARD_ART: Record<CardKind, string> = { bone, cookie, jerky, feast, crow, mugio: CHARACTER_ICONS.mugio };

export const BAG_ART = bag;
export const BACK_ART = back;

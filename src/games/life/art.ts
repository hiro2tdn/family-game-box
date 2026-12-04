/**
 * じんせいすごろくの絵（すべてオリジナル）。
 * 豆柴・マンチカン・むぎおは家族のキャラクター（src/characters/）。
 */
import { CHARACTER_ICONS } from "../../characters";
import panda from "./art/panda.svg?url";
import fox from "./art/fox.svg?url";
import penguin from "./art/penguin.svg?url";
import bear from "./art/bear.svg?url";
import rabbit from "./art/rabbit.svg?url";
import hamster from "./art/hamster.svg?url";
import parakeet from "./art/parakeet.svg?url";

/** 人の絵（engine.ts の HUMAN_NAMES と同じ並び。豆柴・こねこは家族のキャラクター） */
export const HUMAN_ART = [CHARACTER_ICONS.mameshiba, CHARACTER_ICONS.munchkin, panda, fox, penguin, bear];

/** CPU の絵（呼び名は engine.ts の CPU_NAMES） */
export const CPU_ART: Record<string, string> = { うさぎ: rabbit, ハムスター: hamster, インコ: parakeet };

/** ゴールで踊るむぎお */
export const MUGIO_ART = CHARACTER_ICONS.mugio;

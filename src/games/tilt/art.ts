/**
 * ころころボールの絵（すべてオリジナル）。
 * ボールの顔は席の動物（豆柴・こねこは家族のキャラクター）。ゴールではむぎおが待つ
 */
import { CHARACTER_ICONS } from "../../characters";
import panda from "./art/panda.svg?url";
import fox from "./art/fox.svg?url";
import penguin from "./art/penguin.svg?url";
import bear from "./art/bear.svg?url";

/** 席の動物の絵（engine.ts の HUMAN_NAMES と同じ並び） */
export const FACE_ART = [CHARACTER_ICONS.mameshiba, CHARACTER_ICONS.munchkin, panda, fox, penguin, bear];
export const MUGIO_ART = CHARACTER_ICONS.mugio;

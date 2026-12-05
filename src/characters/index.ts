/**
 * 家族のキャラクターのオリジナルの絵（どのゲームからも使う）。
 * むぎおはユーザーの飼い犬（アプリコットのマルプー）。名前と見た目は変えない。
 */
import mugio from "./mugio.svg?url";
import mameshiba from "./mameshiba.svg?url";
import munchkin from "./munchkin.svg?url";

export const CHARACTER_ICONS = {
  /** むぎお（いぬチームの王。ころころレースではスタート・ゴールの線で待つ） */
  mugio,
  /** 豆柴 */
  mameshiba,
  /** マンチカン */
  munchkin,
} as const;

export type CharacterId = keyof typeof CHARACTER_ICONS;

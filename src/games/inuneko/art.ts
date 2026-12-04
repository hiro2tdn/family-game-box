/**
 * いぬねこ将棋の駒の絵（すべてオリジナル）。
 * pieces.json の icon に書いた名前で引く。むぎお・豆柴・マンチカンは家族のキャラクター（src/characters/）。
 */
import { CHARACTER_ICONS } from "../../characters";
import poodle from "./art/poodle.svg?url";
import dachshund from "./art/dachshund.svg?url";
import shiba from "./art/shiba.svg?url";
import mainecoon from "./art/mainecoon.svg?url";
import siamese from "./art/siamese.svg?url";
import bombay from "./art/bombay.svg?url";
import ragdoll from "./art/ragdoll.svg?url";

export const PIECE_ART: Record<string, string> = {
  ...CHARACTER_ICONS,
  poodle,
  dachshund,
  shiba,
  mainecoon,
  siamese,
  bombay,
  ragdoll,
};

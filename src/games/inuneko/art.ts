/**
 * いぬねこ将棋の駒の絵（すべてオリジナル）。
 * pieces.json の icon に書いた名前で引く。王（mugio）と子ども（munchkin）は家族のキャラクター（src/characters/）。
 */
import { CHARACTER_ICONS } from "../../characters";
import poodle from "./art/poodle.svg?url";
import bombay from "./art/bombay.svg?url";
import ragdoll from "./art/ragdoll.svg?url";

export const PIECE_ART: Record<string, string> = {
  ...CHARACTER_ICONS,
  poodle,
  bombay,
  ragdoll,
};

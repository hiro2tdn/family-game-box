import { boxes } from "../games/boxes";
import { cards } from "../games/cards";
import { connect } from "../games/connect";
import { inuneko } from "../games/inuneko";
import { pairs } from "../games/pairs";
import { paint } from "../games/paint";
import { reversi } from "../games/reversi";
import { sugoroku } from "../games/sugoroku";
import { tilt } from "../games/tilt";
import { yacht } from "../games/yacht";
import type { AnyGameModule } from "./types";

/** ゲーム一覧。新しいゲームはここに1行足すだけで追加できる。 */
export const GAMES: AnyGameModule[] = [inuneko, reversi, tilt, boxes, pairs, sugoroku, paint, connect, cards, yacht];

export function findGame(id: string): AnyGameModule | undefined {
  return GAMES.find((g) => g.id === id);
}

import { boxes } from "../games/boxes";
import { inuneko } from "../games/inuneko";
import { reversi } from "../games/reversi";
import { tilt } from "../games/tilt";
import type { AnyGameModule } from "./types";

/** ゲーム一覧。新しいゲームはここに1行足すだけで追加できる。 */
export const GAMES: AnyGameModule[] = [inuneko, reversi, tilt, boxes];

export function findGame(id: string): AnyGameModule | undefined {
  return GAMES.find((g) => g.id === id);
}

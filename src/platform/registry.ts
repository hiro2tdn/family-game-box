import { inuneko } from "../games/inuneko";
import { reversi } from "../games/reversi";
import { life } from "../games/life";
import { tilt } from "../games/tilt";
import type { AnyGameModule } from "./types";

/** ゲーム一覧。新しいゲームはここに1行足すだけで追加できる。 */
export const GAMES: AnyGameModule[] = [inuneko, reversi, tilt, life];

export function findGame(id: string): AnyGameModule | undefined {
  return GAMES.find((g) => g.id === id);
}

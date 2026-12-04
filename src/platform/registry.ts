import { inuneko } from "../games/inuneko";
import type { AnyGameModule } from "./types";

/** ゲーム一覧。新しいゲームはここに1行足すだけで追加できる。 */
export const GAMES: AnyGameModule[] = [inuneko];

export function findGame(id: string): AnyGameModule | undefined {
  return GAMES.find((g) => g.id === id);
}

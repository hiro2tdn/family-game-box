/**
 * いいね（Worker とブラウザで共有する型と、決まりごとの純粋関数）。
 *
 * - いいね：ゲームごとに1つ（家族みんなで1つ。数えない）。ゲームの画面のハートを押した人のブラウザが知らせ、後から来たもので置きかえる
 * - 遊ばれた回数を数えるのはやめた
 */

/** いいね（ハート）をつけた・外したの知らせ */
export interface LikeReport {
  game: string;
  liked: boolean;
}

/** ゲームごとのいいね */
export interface GameStats {
  game: string;
  /** いいね（ゲームごとに1つ） */
  liked: boolean;
}

const isGame = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{1,30}$/.test(v);

export function validLike(v: unknown): LikeReport | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!isGame(o.game) || typeof o.liked !== "boolean") return null;
  return { game: o.game, liked: o.liked };
}

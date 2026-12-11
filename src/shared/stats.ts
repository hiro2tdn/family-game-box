/**
 * 遊ばれた回数（Worker とブラウザで共有する型と、決まりごとの純粋関数）。
 *
 * - 遊んだ回数：ゲームを始めた人のブラウザが、1回のゲームにつき1つの id（部屋コード-シード）で知らせる。同じ id は1回だけ数える
 * - 最後まで遊んだ回数：結果が出たら、部屋の人がそれぞれ知らせる（同じ id は1回だけ）
 * - 一人で遊んだゲーム（人が1人。CPU 相手も）は数えない
 * - いいね：ゲームごとに1つ（家族みんなで1つ。数えない）。ゲームの画面のハートを押した人のブラウザが知らせ、後から来たもので置きかえる
 */

/** 数えるのに要る人の数（CPU をのぞく） */
export const MIN_HUMANS = 2;

/** ゲームを始めたときの知らせ */
export interface PlayReport {
  /** 1回のゲームの id（部屋コード-シード） */
  id: string;
  game: string;
  /** 人の数（CPU をのぞく） */
  humans: number;
  /** CPU の数 */
  cpus: number;
}

export interface FinishReport {
  id: string;
}

/** いいね（ハート）をつけた・外したの知らせ */
export interface LikeReport {
  game: string;
  liked: boolean;
}

/** ゲームごとの数 */
export interface GameStats {
  game: string;
  /** 始めた回数 */
  plays: number;
  /** 最後まで遊んだ回数 */
  finished: number;
  /** いいね（ゲームごとに1つ） */
  liked: boolean;
}

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9A-Za-z-]{1,40}$/.test(v);
const isGame = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{1,30}$/.test(v);
const isCount = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;

export function validPlay(v: unknown): PlayReport | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!isId(o.id) || !isGame(o.game) || !isCount(o.humans, 10) || !isCount(o.cpus, 10)) return null;
  return { id: o.id, game: o.game, humans: o.humans, cpus: o.cpus };
}

export function validFinish(v: unknown): FinishReport | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  return isId(o.id) ? { id: o.id } : null;
}

export function validLike(v: unknown): LikeReport | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!isGame(o.game) || typeof o.liked !== "boolean") return null;
  return { game: o.game, liked: o.liked };
}

/** 1回のゲームの id */
export const playId = (roomCode: string, seed: number) => `${roomCode}-${seed}`;

/** 人気の順（遊ばれた回数の多い順。同じなら最後まで遊んだ回数の多い順、それも同じなら id の順） */
export function byPopularity(games: GameStats[]): GameStats[] {
  return [...games].sort((a, b) => b.plays - a.plays || b.finished - a.finished || a.game.localeCompare(b.game));
}

/** ゲーム選択の種類の中の順（いいねのあるゲームが上。同じなら遊ばれた回数の多い順、さらに同じなら名前の順） */
export function byPlays<T extends { id: string; name: string }>(
  games: readonly T[],
  playsOf: (id: string) => number,
  likedOf: (id: string) => boolean = () => false,
): T[] {
  return [...games].sort(
    (a, b) => Number(likedOf(b.id)) - Number(likedOf(a.id)) || playsOf(b.id) - playsOf(a.id) || a.name.localeCompare(b.name, "ja"),
  );
}

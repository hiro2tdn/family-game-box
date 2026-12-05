/**
 * 遊ばれた回数と「楽しかった？」の評価（Worker とブラウザで共有する型と、決まりごとの純粋関数）。
 *
 * - 遊んだ回数：ゲームを始めた人のブラウザが、1回のゲームにつき1つの id（部屋コード-シード）で知らせる。同じ id は1回だけ数える
 * - 最後まで遊んだ回数：結果が出たら、部屋の人がそれぞれ知らせる（同じ id は1回だけ）
 * - 評価：結果の画面で、ひとりずつ「たのしかった・ふつう・いまいち」をえらぶ。いまいちなら、ひとことも送れる。
 *   同じゲーム（id）で同じ人がえらび直したら、新しいほうにする
 */

export const RATINGS = ["good", "ok", "bad"] as const;
export type Rating = (typeof RATINGS)[number];

/** ひとことの最大の文字数 */
export const COMMENT_MAX = 200;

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

export interface RateReport {
  id: string;
  game: string;
  /** えらんだ人（部屋の中の人の番号） */
  voter: number;
  rating: Rating;
  comment?: string;
}

/** ゲームごとの数 */
export interface GameStats {
  game: string;
  /** 始めた回数 */
  plays: number;
  /** 最後まで遊んだ回数 */
  finished: number;
  good: number;
  ok: number;
  bad: number;
}

/** 開発用：評価についたひとこと */
export interface FeedbackComment {
  game: string;
  rating: Rating;
  comment: string;
  /** 送った時刻（ミリ秒） */
  at: number;
}

export interface FeedbackGame extends GameStats {
  /** 評価の数 */
  votes: number;
  /** いまいちの割合（0〜1。評価がなければ 0） */
  badRate: number;
  /** 最後まで遊ばずにやめた割合（0〜1。始めた回数がなければ 0） */
  quitRate: number;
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

export function validRate(v: unknown): RateReport | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!isId(o.id) || !isGame(o.game) || !isCount(o.voter, 99)) return null;
  if (!RATINGS.includes(o.rating as Rating)) return null;
  if (o.comment !== undefined && typeof o.comment !== "string") return null;
  const comment = typeof o.comment === "string" ? cleanComment(o.comment) : "";
  return { id: o.id, game: o.game, voter: o.voter, rating: o.rating as Rating, ...(comment ? { comment } : {}) };
}

/** ひとことを整える（前後の空白をとり、長すぎたら切る。制御文字はのぞく） */
export function cleanComment(s: string): string {
  // eslint-disable-next-line no-control-regex
  return [...s.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim()].slice(0, COMMENT_MAX).join("");
}

/** 1回のゲームの id */
export const playId = (roomCode: string, seed: number) => `${roomCode}-${seed}`;

/** 人気の順（遊ばれた回数の多い順。同じならたのしかったの多い順、それも同じなら id の順） */
export function byPopularity(games: GameStats[]): GameStats[] {
  return [...games].sort((a, b) => b.plays - a.plays || b.good - a.good || a.game.localeCompare(b.game));
}

/** 開発用：直したほうがよさそうな順（いまいちの割合の高い順。同じなら、いまいちの数・やめた割合の順） */
export function feedbackOrder(games: GameStats[]): FeedbackGame[] {
  return games
    .map((g): FeedbackGame => {
      const votes = g.good + g.ok + g.bad;
      return {
        ...g,
        votes,
        badRate: votes ? g.bad / votes : 0,
        quitRate: g.plays ? Math.max(0, g.plays - g.finished) / g.plays : 0,
      };
    })
    .sort((a, b) => b.badRate - a.badRate || b.bad - a.bad || b.quitRate - a.quitRate || a.game.localeCompare(b.game));
}

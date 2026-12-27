import type { GameResult } from "./types";

/**
 * 点数の多い人の勝ち、という結果を作る（どのゲームからも使う共通の処理）。
 * - 1位が1人なら、その人の勝ち（winner）
 * - 1位が何人かいるときは、その人たちみんなの勝ち（winners）
 * - 全員が同じ点なら引き分け
 * 詳しい記録（details）に「1位　名前　5個」のような順位を1人1行で出す。
 * lowerWins なら、点の少ない人が上（例：手札の残りが少ない人）。format で点の見せ方を変えられる（例：小数1けた）
 */
export function rankResult(
  scores: number[],
  label: (seat: number) => string,
  unit: string,
  reason: string,
  lowerWins = false,
  format: (score: number) => string = String,
): GameResult {
  const key = (s: number) => (lowerWins ? -s : s);
  const best = Math.max(...scores.map(key));
  const top = scores.map((s, i) => (key(s) === best ? i : -1)).filter((i) => i >= 0);
  const order = scores.map((s, i) => ({ s, i })).sort((a, b) => key(b.s) - key(a.s) || a.i - b.i);
  const details = order.map(({ s, i }) => `${scores.filter((x) => key(x) > key(s)).length + 1}位　${label(i)}　${format(s)}${unit}`);
  // 一人で遊んだとき：勝ち負けも順位もないので、記録だけ（見出しは ResultPanel.tsx が「ゲーム終了」にする）
  if (scores.length === 1) return { winner: null, reason, details: [`${label(0)}　${format(scores[0])}${unit}`] };
  if (top.length === scores.length) return { winner: null, reason, details };
  if (top.length === 1) return { winner: top[0], reason, details };
  return { winner: null, winners: top, reason, details };
}

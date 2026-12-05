/**
 * みんなが同時にえらぶゲームの共通の道具。
 * えらんだものは picks[席] に入れ（まだなら null）、みんながえらんだら、ゲームが結果を出して次のラウンドへ。
 * ゲームの getActors に pendingSeats(picks) を返すと、基盤がまだの CPU にえらばせる
 */
export const pendingSeats = (picks: readonly unknown[]): number[] =>
  picks.map((p, i) => (p === null ? i : -1)).filter((i) => i >= 0);

export const allPicked = (picks: readonly unknown[]): boolean => picks.every((p) => p !== null);

export function withPick<T>(picks: readonly (T | null)[], seat: number, value: T): (T | null)[] {
  return picks.map((p, i) => (i === seat ? value : p));
}

export const emptyPicks = <T>(n: number): (T | null)[] => Array(n).fill(null);

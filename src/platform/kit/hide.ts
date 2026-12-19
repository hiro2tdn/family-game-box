/**
 * ルールの view（その席の人に見せてよい状態）を作るための共通の道具。docs/spec/module.md 2.1.2
 * 隠した値は、形を変えずに「わからない」を表す値（HIDDEN）にする。勝負がついたら、基盤が全部を見せる
 */

/** 隠した数（seed・カードの番号など）の代わりに入れる値 */
export const HIDDEN = -1;

/**
 * 乱数の種（seed）を隠す。種がわかると、この先に出る問題・配られるカード・サイコロの目がわかってしまう。
 * 画面で今の回の分が必要なら、種からではなく、状態に入れた「今の回の分」（回ごとの種や問題）を使う
 */
export const hideSeed = <S extends { seed: number }>(s: S): S => ({ ...s, seed: HIDDEN });

/** 全部隠す（山札など。数はわかる） */
export const hideAll = <T>(list: readonly T[], blank: T): T[] => list.map(() => blank);

/** ほかの人の手札を隠す（自分の手札だけ見える。枚数はわかる）。seat が席でない（見ているだけ）なら全部隠す */
export const hideHands = <T>(hands: readonly (readonly T[])[], seat: number, blank: T): T[][] =>
  hands.map((h, p) => (p === seat ? [...h] : hideAll(h, blank)));

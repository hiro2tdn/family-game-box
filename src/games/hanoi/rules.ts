import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";

/**
 * ハノイの塔：左の棒に大きい順に積んだ円盤を、全部右の棒へ移す。
 * 1回に1枚、一番上の円盤だけ動かせる。小さい円盤の上に大きい円盤は置けない。早くできた人の勝ち
 */
export const DISKS = 4;
export const PEGS = 3;
export const TIME = 90;
/** 一番少ない手数 */
export const BEST = 2 ** DISKS - 1;

/** 棒ごとの円盤（下から。数が大きいほど大きい） */
export type Towers = number[][];
export const startTowers = (): Towers => [Array.from({ length: DISKS }, (_, i) => DISKS - i), [], []];
/** from の一番上を to へ動かせるか */
export const canMove = (t: Towers, from: number, to: number) => from !== to && t[from].length > 0 && (t[to].length === 0 || t[to][t[to].length - 1] > t[from][t[from].length - 1]);
export function move(t: Towers, from: number, to: number): Towers {
  if (!canMove(t, from, to)) return t;
  const disk = t[from][t[from].length - 1];
  return t.map((p, i) => (i === from ? p.slice(0, -1) : i === to ? [...p, disk] : p));
}
export const solved = (t: Towers) => t[PEGS - 1].length === DISKS;

export const rules = challengeRules({
  id: "hanoi",
  name: "ハノイの塔",
  category: "classic",
  description: `${DISKS}枚の円盤を、左の棒から右の棒へ全部移す。早くできた人の勝ち`,
  howToPlay: [
    `左の棒に、大きい順に${DISKS}枚の円盤が積んであります。全部を右の棒へ、同じ順に移します。`,
    "動かす円盤の棒をタッチしてから、置く棒をタッチします。1回に動かせるのは一番上の1枚だけ。小さい円盤の上に大きい円盤は置けません。",
    `かかった時間が点（少ないほどよい）。${TIME}秒でできなければ${TIME + 30}秒。一番少ない手数は${BEST}回です。`,
  ],
  rounds: 2,
  min: 0,
  max: TIME + 30,
  lowerWins: true,
  unit: "秒",
  format: (v) => v.toFixed(1),
  cpuScore: (rand) => randInt(rand, 25, 80),
});

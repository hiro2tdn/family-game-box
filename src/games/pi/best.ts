/** 自分の最高記録（言えた桁の数）を、このスマホの中だけに覚えておく。ボタンでもマイクでも、同じ1つの記録 */
import { DIGITS } from "./digits";

// 前は別のゲーム（pivoice）だった。それまでの記録が残るように、名前は変えない
const KEY = "kazoku-game-box:pivoice";

const clean = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v > 0 && v <= DIGITS ? v : 0);

/** 言えた桁の数（まだなければ 0） */
export function loadBest(): number {
  let raw: { best?: unknown; voice?: unknown; typed?: unknown } | null = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    // 読めなければ、まだ記録なし
  }
  // 前は声（voice）とボタン（typed）を分けて覚えていた。その記録は、多い方を使う
  return Math.max(clean(raw?.best), clean(raw?.voice), clean(raw?.typed));
}

/** 今までより多く言えていたら覚える（途中でやめても残るように、言うたびに呼ぶ） */
export function saveBest(reach: number): void {
  if (reach <= loadBest()) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ best: reach }));
  } catch {
    // 覚えられない設定のスマホでは、残らないだけ
  }
}

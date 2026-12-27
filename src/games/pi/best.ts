/** 自分の最高記録（言えた桁の数）を、このスマホの中だけに覚えておく。声だけの記録と、数字のボタンを使った記録は別 */
import { DIGITS } from "./digits";

// 前は別のゲーム（pivoice）だった。それまでの記録が残るように、名前は変えない
const KEY = "kazoku-game-box:pivoice";

export interface Best {
  /** 声だけで言えた桁の数（まだなければ 0） */
  voice: number;
  /** 数字のボタンを使ったときの桁の数（まだなければ 0） */
  typed: number;
}

const clean = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v > 0 && v <= DIGITS ? v : 0);

export function loadBest(): Best {
  let raw: { voice?: unknown; typed?: unknown } | null = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    // 読めなければ、まだ記録なし
  }
  return { voice: clean(raw?.voice), typed: clean(raw?.typed) };
}

/** 今までより多く言えていたら覚える（途中でやめても残るように、言うたびに呼ぶ） */
export function saveBest(reach: number, typed: boolean): void {
  const best = loadBest();
  const kind = typed ? "typed" : "voice";
  if (reach <= best[kind]) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...best, [kind]: reach }));
  } catch {
    // 覚えられない設定のスマホでは、残らないだけ
  }
}

import { useState } from "react";

/**
 * 「自分のコマを選んでから、行き先のマスをタップ」で動かす盤の、選び方の共通の決まり。
 * - 動かせる自分のコマをタップすると選ぶ。同じコマをもう一度タップすると、選ぶのをやめる
 * - 選んでいるときに行き先をタップすると onMove。それ以外のマスなら、選ぶのをやめる
 * - 1手進んだら（resetKey が変わったら）選ぶのをやめる
 * - fixed があれば、そのコマを選んだままにする（チェッカーの続けてとぶとき、1匹しかいないコマなど）
 */
export function usePieceMove(o: {
  /** 自分の番か（番でなければ何も選べない） */
  active: boolean;
  /** 変わったら選ぶのをやめる値（ふつうは手数） */
  resetKey: number;
  /** そのマスのコマの行き先。自分のコマでない・動けないなら [] */
  targetsFrom: (from: number) => number[];
  onMove: (from: number, to: number) => void;
  fixed?: number | null;
}) {
  const [picked, setPicked] = useState<{ key: number; at: number } | null>(null);
  const fixed = o.active ? (o.fixed ?? null) : null;
  const sel = fixed ?? (o.active && picked?.key === o.resetKey ? picked.at : null);
  const targets = new Set(sel !== null ? o.targetsFrom(sel) : []);
  const movable = (i: number) => o.active && fixed === null && o.targetsFrom(i).length > 0;
  return {
    /** 選んでいるマス（なければ null） */
    sel,
    /** 選んだコマの行き先 */
    targets,
    /** タップできるマスか（動かせる自分のコマか、行き先） */
    canTap: (i: number) => targets.has(i) || movable(i),
    tap: (i: number) => {
      if (!o.active) return;
      if (sel !== null && targets.has(i)) o.onMove(sel, i);
      else if (fixed === null) setPicked(i !== sel && movable(i) ? { key: o.resetKey, at: i } : null);
    },
  };
}

import { useState } from "react";

/**
 * 手札や場から、カードを選ぶときの共通の決まり（CardRow の picked・onPick にそのまま渡せる）。
 * - タップすると選ぶ。選んでいるカードをもう一度タップすると、選ぶのをやめる
 * - among にないカード（出した・取られたカード）は、選んでいないことになる
 * - resetOn の値のどれかが変わったら（ふつうは1手進んだら）、全部選ぶのをやめる（useEffect の deps と同じ比べ方）
 * - max 枚まで。1枚だけ選ぶとき（max: 1）は、ほかのカードをタップすると選び直す
 * - fits が false を返すカードをタップすると、そのカードだけを選び直す（例：同じ数だけいっしょに選べる）
 */
export function useCardPicks(o: {
  /** 選べるカード（手札など） */
  among: readonly number[];
  resetOn?: readonly unknown[];
  max?: number;
  fits?: (picked: readonly number[], id: number) => boolean;
}) {
  const key = o.resetOn ?? [];
  const [state, setState] = useState<{ key: readonly unknown[]; ids: number[] }>({ key, ids: [] });
  const same = state.key.length === key.length && state.key.every((v, i) => Object.is(v, key[i]));
  const picked = same ? state.ids.filter((id) => o.among.includes(id)) : [];
  const set = (ids: number[]) => setState({ key, ids });
  const max = o.max ?? Infinity;
  return {
    picked,
    toggle: (id: number) => {
      if (picked.includes(id)) set(picked.filter((x) => x !== id));
      else if (!o.among.includes(id)) return;
      else if ((o.fits && !o.fits(picked, id)) || (max === 1 && picked.length > 0)) set([id]);
      else if (picked.length < max) set([...picked, id]);
    },
    clear: () => set([]),
  };
}

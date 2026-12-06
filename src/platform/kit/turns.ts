import type { ApplyResult } from "../types";

/**
 * 順番のゲームで毎回書くことをまとめる（rules.ts で `...turnRules(isOver, (s, a, player) => { … })`）：
 * applyAction は、終わったゲームと番でない人の操作を先に弾いてから play を呼ぶ。getTurn は終わったら -1、それまでは s.turn
 */
export function turnRules<S extends { turn: number }, A>(isOver: (s: S) => boolean, play: (s: S, a: A, player: number) => ApplyResult<S>) {
  return {
    applyAction: (s: S, a: A, player: number): ApplyResult<S> => {
      if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
      if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
      return play(s, a, player);
    },
    getTurn: (s: S): number => (isOver(s) ? -1 : s.turn),
  };
}

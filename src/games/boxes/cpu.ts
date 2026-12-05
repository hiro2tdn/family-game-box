import { seededRandom } from "../../platform/random";
import { boxesOf, openLines, sideCount } from "./engine";
import type { BoxesAction, BoxesState } from "./types";

/**
 * CPU の線（決定的。同じ状態・同じ seed なら同じ線）。
 * 1. はこを閉じられる線があれば引く
 * 2. なければ、3辺目を作らない（相手にはこを渡さない）線から選ぶ
 * 3. それもなければ、相手に渡すはこがいちばん少ない線を選ぶ
 */
export function cpuAction(state: BoxesState, _player: number, seed: number): BoxesAction {
  const rand = seededRandom(seed);
  const pick = (list: number[]) => list[Math.floor(rand() * list.length)];
  const { size, lines } = state;
  const open = openLines(lines);

  const closing = open.filter((l) => boxesOf(size, l).some((b) => sideCount(size, lines, b) === 3));
  if (closing.length) return { type: "line", line: pick(closing) };

  const safe = open.filter((l) => boxesOf(size, l).every((b) => sideCount(size, lines, b) < 2));
  if (safe.length) return { type: "line", line: pick(safe) };

  let best: number[] = [];
  let bestGive = Infinity;
  for (const l of open) {
    const give = giveaway(state, l);
    if (give < bestGive) {
      bestGive = give;
      best = [l];
    } else if (give === bestGive) best.push(l);
  }
  return { type: "line", line: pick(best) };
}

/** 線 l を引いたあと、次の人が続けて取れるはこの数（閉じられる線を引き続けたとき） */
function giveaway(state: BoxesState, l: number): number {
  const { size } = state;
  const lines = [...state.lines];
  lines[l] = 0;
  let taken = 0;
  for (;;) {
    const next = openLines(lines).find((x) => boxesOf(size, x).some((b) => sideCount(size, lines, b) === 3));
    if (next === undefined) return taken;
    lines[next] = 0;
    taken += boxesOf(size, next).filter((b) => sideCount(size, lines, b) === 4).length;
  }
}

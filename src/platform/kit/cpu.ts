/** CPU を作るときの共通の道具（どれも決定的。rand はシードから作った乱数） */

/** list からランダムに1つ（空なら undefined） */
export function pick<T>(list: readonly T[], rand: () => number): T {
  return list[Math.floor(rand() * list.length)];
}

/** 点のいちばん高いもの（同じならランダム）。list が空なら undefined */
export function pickBest<T>(list: readonly T[], score: (x: T) => number, rand: () => number): T {
  let best: T[] = [];
  let bestScore = -Infinity;
  for (const x of list) {
    const v = score(x);
    if (v > bestScore) {
      bestScore = v;
      best = [x];
    } else if (v === bestScore) best.push(x);
  }
  return pick(best, rand);
}

/** min〜max の整数（両端を含む） */
export const randInt = (rand: () => number, min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));

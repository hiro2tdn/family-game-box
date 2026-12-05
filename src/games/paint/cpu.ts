import { seededRandom } from "../../platform/random";
import { choices, gainOf, neighbors, type PaintAction, type PaintState } from "./engine";

/**
 * CPU の色（決定的）：いちばん多く広がる色。同じなら、陣地のとなりに多い色（次に広げやすい）、それも同じならシードで選ぶ
 */
export function cpuAction(s: PaintState, player: number, seed: number): PaintAction {
  const rand = seededRandom(seed);
  const edge = new Map<number, number>();
  s.owner.forEach((o, i) => {
    if (o !== player) return;
    for (const j of neighbors(s, i)) if (s.owner[j] < 0) edge.set(s.colors[j], (edge.get(s.colors[j]) ?? 0) + 1);
  });
  let best: number[] = [];
  let bestScore = -1;
  for (const c of choices(s, player)) {
    const score = gainOf(s, player, c) * 10 + (edge.get(c) ?? 0);
    if (score > bestScore) {
      bestScore = score;
      best = [c];
    } else if (score === bestScore) best.push(c);
  }
  return { type: "paint", color: best[Math.floor(rand() * best.length)] };
}

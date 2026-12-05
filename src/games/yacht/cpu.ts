import { seededRandom } from "../../platform/random";
import { CATEGORIES, DICE, ROLLS, scoreFor, UPPER, type YachtAction, type YachtState } from "./engine";

/** 役をつけたときの「よさ」：上の6つは、3つそろい（目×3）より多いか少ないかで見る。下の役はそのまま */
function worth(dice: number[], cat: number): number {
  const p = scoreFor(dice, cat);
  if (cat < UPPER) return p - (cat + 1) * 3 + 4;
  if (cat === 6) return p - 22;
  return p;
}

/** あいている役のうち、いちばんよい役 */
function bestCat(s: YachtState, player: number): { cat: number; value: number } {
  let best = { cat: -1, value: -Infinity };
  CATEGORIES.forEach((_, cat) => {
    if (s.sheet[player][cat] !== null) return;
    const v = worth(s.dice, cat);
    if (v > best.value) best = { cat, value: v };
  });
  return best;
}

/** のこすサイコロ：ならびがねらえるならならび、そうでなければいちばん多い目（同じなら大きい目） */
function holdFor(s: YachtState, player: number): boolean[] {
  const d = s.dice;
  const open = (cat: number) => s.sheet[player][cat] === null;
  const distinct = [...new Set(d)].sort((a, b) => a - b);
  for (const run of [
    [1, 2, 3, 4],
    [2, 3, 4, 5],
    [3, 4, 5, 6],
    [1, 2, 3],
    [2, 3, 4],
    [3, 4, 5],
    [4, 5, 6],
  ]) {
    if ((open(9) || open(10)) && run.length === 4 && run.every((v) => distinct.includes(v))) {
      const used = new Set<number>();
      return d.map((v) => (run.includes(v) && !used.has(v) ? (used.add(v), true) : false));
    }
  }
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const v of d) counts[v]++;
  let target = 6;
  for (let v = 6; v >= 1; v--) if (counts[v] > counts[target]) target = v;
  return d.map((v) => v === target);
}

/**
 * CPU の手（決定的）。
 * - まだふっていなければ、ふる
 * - よい役ができていたら（またはもうふれなければ）、いちばんよい役に点をつける
 * - そうでなければ、そろいそうなサイコロをのこして、ふりなおす
 */
export function cpuAction(s: YachtState, player: number, seed: number): YachtAction {
  const rand = seededRandom(seed);
  if (s.left === ROLLS) return { type: "roll" };
  const best = bestCat(s, player);
  const great = best.cat >= 8 && best.value >= 15;
  if (s.left === 0 || great || best.value >= 12 + rand() * 6) return { type: "score", cat: best.cat };
  const hold = holdFor(s, player);
  if (hold.filter(Boolean).length >= DICE) return { type: "score", cat: best.cat };
  return { type: "roll", hold };
}

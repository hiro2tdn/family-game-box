import { roundsRules } from "../../platform/kit/rounds";
import { mixSeed, seededRandom } from "../../platform/random";

/**
 * ころころおとし：くぎがならんだ板の上から、どこにボールを落とすかえらぶ。
 * ボールはくぎで右か左にはねて（シードで決まる）、下の箱に入る。同じ箱に入った人どうしは点をわける
 */
export const SLOTS = 7;
export const ROWS = 6;
export const BUCKETS = [2, 4, 1, 8, 1, 4, 2];
/** くぎごとのはね方（そのラウンドのそのくぎ。みんな同じ） */
const bounce = (seed: number, round: number, row: number, x: number) => (seededRandom(mixSeed(seed, 9000 + round * 100 + row * 10 + x))() < 0.5 ? -1 : 1);
/** 落とした場所から、通るところのならび（さいごが入る箱） */
export function pathOf(seed: number, round: number, start: number): number[] {
  const out = [start];
  let x = start;
  for (let r = 0; r < ROWS; r++) {
    let nx = x + bounce(seed, round, r, x);
    if (nx < 0 || nx >= SLOTS) nx = x - (nx - x);
    x = nx;
    out.push(x);
  }
  return out;
}
export interface PlinkoExtra {
  last: number[][] | null;
}
export const rules = roundsRules<PlinkoExtra>({
  id: "plinko",
  name: "ころころおとし",
  category: "dice",
  description: "くぎの板の上から、ボールを落とす場所をえらぶ。下の箱の点がもらえる。同じ箱に入ったら点をわける（2〜4人。足りない席は CPU）",
  howToPlay: [
    `上の${SLOTS}か所から、ボールを落とす場所をえらびます。ボールはくぎで左右にはねて、下の箱に入ります（はね方は毎回かわります）。`,
    `箱の点：${BUCKETS.join("・")}。同じ箱に入った人どうしは、点をわけます（切りすて）。6回で点の多い人の勝ち。`,
  ],
  rounds: 6,
  unit: "点",
  init: () => ({ last: null }),
  choices: () => Array.from({ length: SLOTS }, (_, k) => k),
  resolve: (s, picks) => {
    const paths = picks.map((p) => pathOf(s.seed, s.round, Number(p)));
    const ends = paths.map((p) => p[p.length - 1]);
    return {
      points: ends.map((e) => Math.floor(BUCKETS[e] / ends.filter((x) => x === e).length)),
      extra: { last: paths },
      note: `箱：${ends.map((e) => BUCKETS[e]).join("・")}`,
    };
  },
  cpuPick: (_s, _p, rand) => Math.floor(rand() * SLOTS),
});

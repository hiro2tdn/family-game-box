import { roundsRules } from "../../platform/kit/rounds";
import { mixSeed, seededRandom } from "../../platform/random";

/**
 * ききゅうレース：毎回、ききゅうの高さ（ひくい・まんなか・たかい）をえらぶ。高さごとに風の強さがちがう（天気よほうの はばの中で決まる）。
 * 同じ高さをえらんだ人が多いと、こみあって進みにくい。進んだきょりで競う
 */
export const LEVELS = ["ひくい", "まんなか", "たかい"];
/** 高さごとの風の はば（いちばん弱い〜いちばん強い） */
export const RANGES: [number, number][] = [
  [2, 3],
  [1, 5],
  [0, 8],
];
export const ROUNDS = 7;
/** そのラウンドの、高さごとの本当の風（シードで決まる） */
export const windOf = (seed: number, round: number) => RANGES.map(([lo, hi], k) => lo + Math.floor(seededRandom(mixSeed(seed, 800 + round * 3 + k))() * (hi - lo + 1)));
export interface RaceExtra {
  dist: number[];
  lastWind: number[] | null;
}
export const rules = roundsRules<RaceExtra>({
  id: "balloonrace",
  minSeats: 3,
  name: "ききゅうレース",
  category: "mind",
  description: "ききゅうの高さをえらんで風にのる。高いほど風が強いかもしれないけど、みんなと同じ高さだとこみあう（3〜4人。足りない席は CPU）",
  howToPlay: [
    `毎回、ききゅうの高さをえらびます。風の強さは、ひくい ${RANGES[0].join("〜")}・まんなか ${RANGES[1].join("〜")}・たかい ${RANGES[2].join("〜")} のどれかになります。`,
    "同じ高さをえらんだ人がいると、こみあって1人につき1ずつ進みにくくなります（0より下にはならない）。",
    `進んだきょりが点。${ROUNDS}回で点の多い人の勝ち。`,
  ],
  rounds: ROUNDS,
  unit: "km",
  init: (n) => ({ dist: Array(n).fill(0), lastWind: null }),
  choices: () => [0, 1, 2],
  resolve: (s, picks) => {
    const wind = windOf(s.seed, s.round);
    const lv = picks.map(Number);
    const moved = lv.map((l) => Math.max(0, wind[l] - (lv.filter((x) => x === l).length - 1)));
    return { points: moved, extra: { dist: s.extra.dist.map((d, i) => d + moved[i]), lastWind: wind }, note: `風：${LEVELS.map((n, k) => `${n}${wind[k]}`).join("・")}` };
  },
  cpuPick: (_s, _p, rand) => {
    const x = rand();
    return x < 0.3 ? 0 : x < 0.65 ? 1 : 2;
  },
});

import { roundsRules } from "../../platform/kit/rounds";
import { mixSeed, seededRandom } from "../../platform/random";

/**
 * ふうせんふくらまし：みんなのふうせんは、何回ふくらませたらわれるか決まっている（見えない。毎回ちがう）。
 * 何回ふくらませるか、みんな同時にえらぶ。われなかったら、その回数が点。われたら0点。
 * いちばんたくさんふくらませて、われなかった人は +3
 */
export const MAX = 10;
export const limitOf = (seed: number, round: number) => 2 + Math.floor(seededRandom(mixSeed(seed, 500 + round))() * (MAX - 2));

export const rules = roundsRules({
  id: "balloon",
  name: "ふうせんふくらまし",
  category: "dice",
  description: "ふうせんを何回ふくらませるか、みんな同時にえらぶ。われなければその分の点、われたら0点（2〜4人。足りない席は CPU）",
  howToPlay: [
    `ふうせんは 2〜${MAX - 1}回のどこかでわれます（毎回かわる。見えません）。何回ふくらませるかを1〜${MAX}からえらびます。`,
    "われなかったら、ふくらませた回数が点。われたら0点。われなかった人の中でいちばん多くふくらませた人は、さらに3点。",
    "6回で点の多い人の勝ち。",
  ],
  rounds: 6,
  unit: "点",
  choices: () => Array.from({ length: MAX }, (_, k) => k + 1),
  resolve: (s, picks) => {
    const limit = limitOf(s.seed, s.round);
    const n = picks.map(Number);
    const safe = n.map((x) => x <= limit);
    const top = Math.max(0, ...n.filter((_x, i) => safe[i]));
    return {
      points: n.map((x, i) => (safe[i] ? x + (x === top ? 3 : 0) : 0)),
      note: `${limit + 1}回めでわれた`,
    };
  },
  cpuPick: (_s, _p, rand) => 2 + Math.floor(rand() * 5),
});

import { roundsRules } from "../../platform/kit/rounds";
import { mixSeed, seededRandom } from "../../platform/random";

/**
 * お仕事選び：4つのおしごとに、毎回ちがうごほうびがつく。みんな同時に1つ選ぶ。
 * 同じおしごとを選んだ人どうしは、ごほうびをわける。だれも選ばなかったおしごとは、次の回にごほうびが増える
 */
export const JOBS = ["はたけ", "つり", "まきわり", "おみせ"];
export const ROUNDS = 7;
export interface WorkExtra {
  reward: number[];
}
const newReward = (seed: number, round: number) => JOBS.map((_j, k) => 2 + Math.floor(seededRandom(mixSeed(seed, 1200 + round * 4 + k))() * 6));
export const rules = roundsRules<WorkExtra>({
  id: "workers",
  minSeats: 3,
  name: "お仕事選び",
  category: "mind",
  description: "ごほうびの多いおしごとを選びたい。でも同じおしごとを選んだ人とは、ごほうびをわけることに",
  howToPlay: [
    "4つのおしごとに、ごほうびの点がついています。みんな同時に1つ選びます。",
    "同じおしごとを選んだ人どうしは、ごほうびをわけます（切りすて）。だれも選ばなかったおしごとは、次の回にそのごほうびが残って、新しいごほうびが足されます。",
    `${ROUNDS}回で点の多い人の勝ち。`,
  ],
  rounds: ROUNDS,
  unit: "点",
  init: () => ({ reward: [0, 0, 0, 0] }),
  choices: () => [0, 1, 2, 3],
  resolve: (s, picks) => {
    const now = rewardNow(s.seed, s.round, s.extra);
    const ks = picks.map(Number);
    const count = (k: number) => ks.filter((x) => x === k).length;
    return {
      points: ks.map((k) => Math.floor(now[k] / count(k))),
      // 選ばれなかったおしごとのごほうびは、次に残る
      extra: { reward: now.map((r, k) => (count(k) ? 0 : r)) },
      note: JOBS.map((j, k) => `${j}${now[k]}`).join("・"),
    };
  },
  // CPU：ごほうびが多いところを、少しばらしてえらぶ
  cpuPick: (s, _p, rand) => {
    const now = rewardNow(s.seed, s.round, s.extra);
    return [0, 1, 2, 3].reduce((b, k) => (now[k] + rand() * 4 > now[b] + rand() * 4 ? k : b), 0);
  },
});
/** 今の回のごほうび（残っていた分＋新しい分） */
export const rewardNow = (seed: number, round: number, x: WorkExtra) => newReward(seed, round).map((r, k) => r + x.reward[k]);

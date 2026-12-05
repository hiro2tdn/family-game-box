import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";

/** つみあげタワー：左右に動くつみきを、タップで落として積む。はみ出た分はけずれる。何だん積めるか */
export const START_W = 60;
export const MAX_FLOORS = 30;
/** だんごとの速さ（だんだん速く） */
export const speedOf = (floor: number) => 40 + floor * 4;
export const rules = challengeRules({
  id: "tower",
  name: "つみあげタワー",
  category: "action",
  description: "左右に動くつみきを、ちょうどいいときにタップして積む。はみ出た分はけずれていく。高く積んだ人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: ["つみきが左右に動いています。タップすると落ちて、下のつみきの上にのります。", "はみ出た分はけずれて、つみきが小さくなります。のらなかったらおしまい。積めただんの数が点（いちばん多くて30）。"],
  rounds: 2,
  min: 0,
  max: MAX_FLOORS,
  unit: "だん",
  cpuScore: (rand) => randInt(rand, 6, 16),
});

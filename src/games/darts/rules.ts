import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";

/** 的当て：横に動く線で横の位置を、縦に動く線で縦の位置を決めて、まとに当てる。3回の点の合計 */
export const THROWS = 3;
/** まとの中心からのきょり（0〜1）→ 点 */
export const pointsAt = (d: number) => (d < 0.1 ? 10 : d < 0.25 ? 7 : d < 0.45 ? 5 : d < 0.7 ? 3 : d < 1 ? 1 : 0);
export const rules = challengeRules({
  id: "darts",
  name: "的当て",
  description: "ゆれる線をタイミングよくとめて、まとの真ん中をねらう。3回の合計点をきそう",
  category: "action",
  howToPlay: ["横に動く線をタップでとめ、次に縦に動く線を止めると、そこに当たります。", `真ん中ほど高い点（10・7・5・3・1）。${THROWS}回投げた合計が点です。`],
  rounds: 2,
  min: 0,
  max: 30,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 10, 24),
});

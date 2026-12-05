import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";

/** まとあて：よこに動く線でよこの位置を、たてに動く線でたての位置を決めて、まとに当てる。3回の点の合計 */
export const THROWS = 3;
/** まとの中心からのきょり（0〜1）→ 点 */
export const pointsAt = (d: number) => (d < 0.1 ? 10 : d < 0.25 ? 7 : d < 0.45 ? 5 : d < 0.7 ? 3 : d < 1 ? 1 : 0);
export const rules = challengeRules({
  id: "darts",
  name: "まとあて",
  description: "ゆれる線をタイミングよくとめて、まとのまん中をねらう。3回の合計点をきそう（2〜4人。足りない席は CPU）",
  category: "action",
  howToPlay: ["よこに動く線をタップでとめ、次にたてに動く線をとめると、そこに当たります。", `まん中ほど高い点（10・7・5・3・1）。${THROWS}回投げた合計が点です。`],
  rounds: 2,
  min: 0,
  max: 30,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 10, 24),
});

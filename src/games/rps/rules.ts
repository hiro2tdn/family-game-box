import { roundsRules } from "../../platform/kit/rounds";
import { pick } from "../../platform/kit/cpu";

/** じゃんけんバトル：みんなで同時にじゃんけん。勝った人に1点。7回で多い人の勝ち */
export const HANDS = ["gu", "choki", "pa"] as const;
export const HAND_NAMES: Record<string, string> = { gu: "グー", choki: "チョキ", pa: "パー" };
/** a が b に勝つか */
const beats = (a: string, b: string) => (a === "gu" && b === "choki") || (a === "choki" && b === "pa") || (a === "pa" && b === "gu");

export const rules = roundsRules({
  id: "rps",
  name: "じゃんけんバトル",
  description: "みんなで同時にじゃんけん。勝った人に1点。7回やって点の多い人の勝ち（2〜4人。足りない席は CPU）",
  category: "mind",
  howToPlay: ["グー・チョキ・パーから1つえらびます。", "出た手が2種類なら、勝った手の人みんなに1点。3種類そろったり、みんな同じならあいこ（点なし）です。"],
  rounds: 7,
  unit: "点",
  choices: () => [...HANDS],
  resolve: (_s, picks) => {
    const kinds = [...new Set(picks.map(String))];
    if (kinds.length !== 2) return { points: picks.map(() => 0), note: "あいこ" };
    const win = beats(kinds[0], kinds[1]) ? kinds[0] : kinds[1];
    return { points: picks.map((p) => (p === win ? 1 : 0)), note: `${HAND_NAMES[win]}の勝ち！` };
  },
  // CPU はおおむねランダム。前に勝った手を少し出しやすい
  cpuPick: (s, _p, rand) => {
    const last = s.history[s.history.length - 1];
    const won = last?.picks.find((_x, i) => last.points[i] > 0);
    return won && rand() < 0.3 ? won : pick(HANDS, rand);
  },
});

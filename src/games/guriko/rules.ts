import { pickBest } from "../../platform/kit/cpu";
import { roundsRules } from "../../platform/kit/rounds";

/**
 * グリコ：みんなで同時にじゃんけん。勝った手で階段を上る。
 * グーで勝てば「グ・リ・コ」で3段、チョキは「チ・ヨ・コ・レ・イ・ト」、パーは「パ・イ・ナ・ツ・プ・ル」で6段。
 * あいこ（みんな同じ手、または3つの手がそろった）ならだれも進まない。先に GOAL 段に着いた人の勝ち
 */
export const HANDS = ["gu", "choki", "pa"] as const;
export type Hand = (typeof HANDS)[number];
export const HAND_NAMES: Record<Hand, string> = { gu: "グー", choki: "チョキ", pa: "パー" };
export const STEPS: Record<Hand, number> = { gu: 3, choki: 6, pa: 6 };
export const CHANT: Record<Hand, string> = { gu: "グ・リ・コ", choki: "チ・ヨ・コ・レ・イ・ト", pa: "パ・イ・ナ・ツ・プ・ル" };
export const GOAL = 30;
/** これだけやっても着かなければ、上った段の多い人の勝ち */
export const MAX_ROUNDS = 40;
const beats = (a: Hand, b: Hand) => (a === "gu" && b === "choki") || (a === "choki" && b === "pa") || (a === "pa" && b === "gu");

export const rules = roundsRules<null>({
  id: "guriko",
  name: "グリコ",
  category: "classic",
  description: "みんなで同時にじゃんけん。グーで勝てば3段、チョキとパーで勝てば6段上る。先に一番上に着いた人の勝ち",
  howToPlay: [
    "みんなで同時にグー・チョキ・パーを1つ選びます。",
    `勝った人は階段を上ります。グーなら「${CHANT.gu}」で${STEPS.gu}段、チョキなら「${CHANT.choki}」、パーなら「${CHANT.pa}」で${STEPS.pa}段です。`,
    "みんな同じ手か、3つの手がそろったら、あいこでだれも進みません。",
    `先に${GOAL}段に着いた人の勝ち。${MAX_ROUNDS}回で決まらなければ、上った段の多い人の勝ちです。`,
  ],
  rounds: MAX_ROUNDS,
  unit: "段",
  choices: () => [...HANDS],
  resolve: (s, picks) => {
    const hands = picks.map(String) as Hand[];
    const kinds = [...new Set(hands)];
    if (kinds.length !== 2) return { points: hands.map(() => 0), note: "あいこ" };
    const win = beats(kinds[0], kinds[1]) ? kinds[0] : kinds[1];
    // 一番上より先には行かない
    const points = hands.map((h, i) => (h === win ? Math.min(STEPS[h], GOAL - s.scores[i]) : 0));
    return { points, note: `${HAND_NAMES[win]}の勝ち！ ${CHANT[win]}` };
  },
  endEarly: (s) => s.scores.some((v) => v >= GOAL),
  reason: (s) => (s.scores.some((v) => v >= GOAL) ? `先に${GOAL}段に着いた` : `${MAX_ROUNDS}回で上った段の多さ`),
  // CPU：ほぼランダム（少しだけチョキとパーを多めに）
  cpuPick: (_s, _seat, rand) => pickBest([...HANDS], (h) => (h === "gu" ? 0 : 0.15) + rand(), rand),
});

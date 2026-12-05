import { roundsRules } from "../../platform/kit/rounds";

/**
 * なかよし？ひとりじめ？：みんな同時に「わける」か「ひとりじめ」をえらぶ。
 * みんな「わける」なら全員3点。ひとりじめが1人だけなら、その人が6点で、ほかは0点。
 * ひとりじめが2人以上なら、ひとりじめした人は −1点、わけた人は1点
 */
export const rules = roundsRules({
  id: "trust",
  minSeats: 3,
  name: "なかよし？ひとりじめ？",
  category: "mind",
  description: "「わける」か「ひとりじめ」かを同時にえらぶ。みんなでわければ全員に点。でもひとりじめが多いと…（3〜4人。足りない席は CPU）",
  howToPlay: [
    "みんなで「わける」なら、全員3点。",
    "「ひとりじめ」が1人だけなら、その人が6点、ほかの人は0点。",
    "「ひとりじめ」が2人以上なら、ひとりじめした人は1点へり、わけた人は1点。8回で点の多い人の勝ち。",
  ],
  rounds: 8,
  unit: "点",
  choices: () => ["share", "grab"],
  resolve: (_s, picks) => {
    const grabs = picks.filter((p) => p === "grab").length;
    return {
      points: picks.map((p) => (grabs === 0 ? 3 : grabs === 1 ? (p === "grab" ? 6 : 0) : p === "grab" ? -1 : 1)),
      note: grabs === 0 ? "みんなでわけた" : grabs === 1 ? "ひとりじめ成功" : "ひとりじめがぶつかった",
    };
  },
  // CPU：前の回にひとりじめした人がいたら、少しひとりじめしやすくなる
  cpuPick: (s, _p, rand) => {
    const last = s.history[s.history.length - 1];
    const angry = last?.picks.some((p) => p === "grab") ? 0.35 : 0.15;
    return rand() < angry ? "grab" : "share";
  },
});

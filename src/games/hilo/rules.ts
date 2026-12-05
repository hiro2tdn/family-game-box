import { roundsRules } from "../../platform/kit/rounds";
import { shuffledIds } from "../../platform/kit/cards";

/** つぎは大きい？小さい？：場のカードより、次のカードが大きいか小さいかを、みんなで同時に当てる */
export const RANKS = 13;
export interface HiLoExtra {
  deck: number[];
  pos: number;
}
export const rankAt = (x: HiLoExtra, pos = x.pos) => (x.deck[pos] % RANKS) + 1;

export const rules = roundsRules<HiLoExtra>({
  id: "hilo",
  name: "つぎは大きい？小さい？",
  category: "cards",
  description: "場のカードより、次にめくるカードが大きいか小さいかを、みんなで同時に当てる（2〜4人。足りない席は CPU）",
  howToPlay: ["場のカード（1〜13）を見て、次にめくるカードが「大きい」か「小さい」かをえらびます。", "当たった人に1点。同じ数だったら、みんな0点です。10回で点の多い人の勝ち。"],
  rounds: 10,
  unit: "点",
  init: (_n, rand) => ({ deck: shuffledIds(RANKS * 4, rand), pos: 0 }),
  choices: () => ["hi", "lo"],
  resolve: (s, picks) => {
    const now = rankAt(s.extra);
    const next = rankAt(s.extra, s.extra.pos + 1);
    const ans = next > now ? "hi" : next < now ? "lo" : null;
    return {
      points: picks.map((p) => (p === ans ? 1 : 0)),
      extra: { ...s.extra, pos: s.extra.pos + 1 },
      note: `${now} → ${next}（${ans === "hi" ? "大きい" : ans === "lo" ? "小さい" : "同じ"}）`,
    };
  },
  cpuPick: (s, _p, rand) => {
    const n = rankAt(s.extra);
    return n > 7 ? "lo" : n < 7 ? "hi" : rand() < 0.5 ? "hi" : "lo";
  },
});

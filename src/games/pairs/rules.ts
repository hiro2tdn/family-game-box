import { HIDDEN } from "../../platform/kit/hide";
import { defineRules } from "../../platform/types";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, SEAT_NAMES, type PairsAction, type PairsOptions, type PairsState } from "./engine";

/** pairs のルール（画面を除く。テストからも読む） */
export const rules = defineRules<PairsState, PairsAction, PairsOptions>({
  id: "pairs",
  name: "ペア探し",
  category: "deduce",
  description: "伏せたカードを2枚ずつめくり、同じ絵がそろったら自分のもの。一番多くそろえた人の勝ち",
  minPlayers: 2,
  maxPlayers: 4,
  cpuAction,
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    "順番に、伏せてあるカードを2枚めくります。",
    "2枚が同じ絵なら、その組は自分のもの。続けてもう一度めくれます。",
    "違う絵なら、次の人の番。2枚は次の人がめくるまで表のままなので、よく見て覚えましょう。",
    "全部のカードがそろったら終わり。一番多く組をそろえた人の勝ちです。",
  ],
  defaultOptions: { size: "medium" },
  createInitialState: (o, seed, players, names) => createInitialState(o, seed, players, names),
  applyAction,
  getTurn,
  // 伏せてあるカードは隠す（取ったカード、めくっているカード、さっきめくった2枚は見える）
  view: (s) => ({
    ...s,
    cards: s.cards.map((c, i) => (s.owner[i] >= 0 || s.open.includes(i) || (s.last && (s.last.a === i || s.last.b === i)) ? c : HIDDEN)),
  }),
  getResult,
});

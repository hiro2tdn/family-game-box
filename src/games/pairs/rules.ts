import { defineRules } from "../../platform/types";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, SEAT_NAMES, type PairsAction, type PairsOptions, type PairsState } from "./engine";

/** pairs のルール（画面を除く。テストからも読む） */
export const rules = defineRules<PairsState, PairsAction, PairsOptions>({
  id: "pairs",
  name: "ペアさがし",
  category: "brain",
  description: "伏せたカードを2枚ずつめくり、同じ絵がそろったら自分のもの。いちばん多くそろえた人の勝ち（2〜4人。足りない席は CPU）",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    "順番に、伏せてあるカードを2枚めくります。",
    "2枚が同じ絵なら、その組は自分のもの。続けてもう一度めくれます。",
    "ちがう絵なら、次の人の番。2枚は次の人がめくるまで表のままなので、よく見て覚えましょう。",
    "全部のカードがそろったら終わり。いちばん多く組をそろえた人の勝ちです。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。CPU もときどき忘れます。",
  ],
  defaultOptions: { size: "medium" },
  createInitialState: (o, seed, players, names) => createInitialState(o, seed, players, names),
  applyAction,
  getTurn,
  getResult,
});

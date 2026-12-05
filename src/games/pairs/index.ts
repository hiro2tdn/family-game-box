import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, SEAT_NAMES, type PairsAction, type PairsOptions, type PairsState } from "./engine";
import { SizeEditor } from "./OptionsEditor";

export const pairs = defineGame<PairsState, PairsAction, PairsOptions>({
  id: "pairs",
  name: "ペアさがし",
  description: "伏せたカードを2枚ずつめくり、同じ絵がそろったら自分のもの。いちばん多くそろえた人の勝ち（2〜4人。足りない席は CPU）",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES,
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
  Board,
  OptionsEditor: SizeEditor,
});

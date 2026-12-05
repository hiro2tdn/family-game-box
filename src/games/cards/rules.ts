import { defineRules } from "../../platform/types";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, HAND, SEAT_NAMES, type CardsAction, type CardsState } from "./engine";

/** cards のルール（画面を除く。テストからも読む） */
export const rules = defineRules<CardsState, CardsAction, Record<string, never>>({
  id: "cards",
  name: "カードだし",
  category: "cards",
  description: "色か数が同じカードを順番に出していき、手札を先になくした人の勝ち（2〜4人。足りない席は CPU）",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    `はじめに${HAND}枚ずつ配ります。カードは4色（あか・あお・きいろ・みどり）と1〜9の数、それに「どれでも」カードがあります。`,
    "自分の番に、まん中のカードと「色」か「数」が同じカードを1枚出します。出せるカードは少し浮いて見えます。",
    "「どれでも」カードはいつでも出せて、次の色を自分でえらべます。",
    "出せないとき（出したくないときも）は、山札から1枚引いて次の人の番です。",
    "手札を先にぜんぶ出した人の勝ちです。ほかの人の手札の枚数は、上の札に出ます。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームのはじめにランダムで決まります。",
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => createInitialState(seed, players, names),
  applyAction,
  getTurn,
  getResult,
});

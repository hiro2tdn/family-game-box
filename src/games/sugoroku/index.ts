import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { applyAction, createInitialState, getResult, getTurn, SEAT_NAMES, type SugorokuAction, type SugorokuOptions, type SugorokuState } from "./engine";
import { OptionsEditor } from "./OptionsEditor";

export const sugoroku = defineGame<SugorokuState, SugorokuAction, SugorokuOptions>({
  id: "sugoroku",
  name: "わんにゃんすごろく",
  description: "順番にサイコロをふって、マスを進むレース。しかけのマスもあるよ。いちばん先に、むぎおの待つゴールに着いた人の勝ち（2〜4人。足りない席は CPU）",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  // CPU もサイコロをふるだけ
  cpuAction: () => ({ type: "roll" }),
  playerNames: SEAT_NAMES,
  usesNames: true,
  howToPlay: [
    "順番に「ふる」でサイコロをふり、出た目の数だけ進みます。スタートは左下、ゴールはいちばん上です。",
    "しかけのマスに止まると：「すすむ」はさらに進む、「もどる」はもどる、「1回休み」は次の番がとばされる、「もう1回」はもう一度ふれます。",
    "ゴールにぴったりでなくても、着いたらゴールです。いちばん先に着いた人の勝ち。",
    "しかけのマスの場所は、ゲームごとに変わります。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームのはじめにランダムで決まります。",
  ],
  defaultOptions: { course: "short" },
  createInitialState,
  applyAction,
  getTurn,
  getResult,
  Board,
  OptionsEditor,
});

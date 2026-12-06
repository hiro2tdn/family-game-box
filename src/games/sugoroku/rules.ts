import { defineRules } from "../../platform/types";
import { applyAction, createInitialState, getResult, getTurn, SEAT_NAMES, type SugorokuAction, type SugorokuOptions, type SugorokuState } from "./engine";

/** sugoroku のルール（画面を除く。テストからも読む） */
export const rules = defineRules<SugorokuState, SugorokuAction, SugorokuOptions>({
  id: "sugoroku",
  name: "わんにゃんすごろく",
  category: "dice",
  description: "順番にサイコロを振って、マスを進むレース。しかけのマスもあるよ。一番先に、むぎおの待つゴールに着いた人の勝ち",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  // CPU もサイコロを振るだけ
  cpuAction: () => ({ type: "roll" }),
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    "順番に「振る」でサイコロをふり、出た目の数だけ進みます。スタートは左下、ゴールは一番上です。",
    "しかけのマスに止まると：「進む」はさらに進む、「戻る」は戻る、「1回休み」は次の番が飛ばされる、「もう1回」はもう一度ふれます。",
    "ゴールにぴったりでなくても、着いたらゴールです。一番先に着いた人の勝ち。",
    "先にふる人が有利にならないように、後の番の人ほど、スタートの少し先から始まります。",
    "しかけのマスの場所は、ゲームごとに変わります。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームの最初にランダムで決まります。",
  ],
  defaultOptions: { course: "short" },
  createInitialState,
  applyAction,
  getTurn,
  getResult,
});

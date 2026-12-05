import { defineRules } from "../../platform/types";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, LINE, SEAT_NAMES, type ConnectAction, type ConnectOptions, type ConnectState } from "./engine";

/** connect のルール（画面を除く。テストからも読む） */
export const rules = defineRules<ConnectState, ConnectAction, ConnectOptions>({
  id: "connect",
  name: "つなげて4",
  category: "classic",
  description: "上からこまを落として積んでいき、たて・よこ・ななめに4つならべた人の勝ち（2〜4人。足りない席は CPU）",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    "順番に、列をえらんでこまを1つ落とします。こまは下から積もります。",
    `自分のこまを、たて・よこ・ななめのどれかに${LINE}つならべた人の勝ちです。`,
    "盤がいっぱいになっても、だれもならばなければ引き分けです。",
    "ほかの人がならべそうなところは、先にふさぎましょう。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームのはじめにランダムで決まります。",
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => createInitialState(players, names),
  applyAction,
  getTurn,
  getResult,
});

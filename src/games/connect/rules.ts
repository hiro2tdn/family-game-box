import { defineRules } from "../../platform/types";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, LINE, SEAT_NAMES, type ConnectAction, type ConnectOptions, type ConnectState } from "./engine";

/** connect のルール（画面を除く。テストからも読む） */
export const rules = defineRules<ConnectState, ConnectAction, ConnectOptions>({
  id: "connect",
  name: "つなげて4",
  category: "board",
  description: "上からコマを落として積んでいき、縦・横・斜めに4つ並べた人の勝ち",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    "順番に、列を選んでコマを1つ落とします。コマは下から積もります。先の人が有利になりすぎないように、一番最初の1個だけは真ん中の列に落とせません。",
    `自分のコマを、縦・横・斜めのどれかに${LINE}つならべた人の勝ちです。`,
    "盤がいっぱいになっても、だれもならばなければ引き分けです。",
    "ほかの人が並べそうなところは、先にふさぎましょう。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームの最初にランダムで決まります。",
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => createInitialState(players, names),
  applyAction,
  getTurn,
  getResult,
});

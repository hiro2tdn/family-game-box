import { defineRules } from "../../platform/types";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, SEAT_NAMES } from "./engine";
import type { BoxesAction, BoxesOptions, BoxesState } from "./types";

/** boxes のルール（画面を除く。テストからも読む） */
export const rules = defineRules<BoxesState, BoxesAction, BoxesOptions>({
  id: "boxes",
  name: "箱取り",
  category: "board",
  description: "点と点の間に順番に線を引き、四角いはこを閉じたら自分のもの。箱を一番多く取った人の勝ち",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    "点が並んだ盤に、順番に線を1本ずつ引きます。線は、隣あう点と点の間（縦か、横）に引けます。",
    "引きたい線をタップするとえらばれ、もう一度タップすると引けます。",
    "線を引いて四角いはこの4辺がそろったら、その箱は自分のもの。箱を取ったら、続けてもう1本引けます。",
    "3辺がそろったはこを作ると、次の人に取られてしまいます。なるべく作らないように引きましょう。",
    "全部の箱が取られたら終わり。箱を一番多く取った人の勝ちです。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームの最初にランダムで決まります。",
  ],
  defaultOptions: { size: "medium" },
  createInitialState: (options, _seed, players, names) => createInitialState(options, players, names),
  applyAction,
  getTurn,
  getResult,
});

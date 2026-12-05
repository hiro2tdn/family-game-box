import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, SEAT_NAMES } from "./engine";
import { OptionsEditor } from "./OptionsEditor";
import type { BoxesAction, BoxesOptions, BoxesState } from "./types";

export const boxes = defineGame<BoxesState, BoxesAction, BoxesOptions>({
  id: "boxes",
  name: "はこ取り",
  description: "点と点のあいだに順番に線を引き、四角いはこを閉じたら自分のもの。はこをいちばん多く取った人の勝ち（2〜4人。足りない席は CPU）",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES,
  usesNames: true,
  howToPlay: [
    "点がならんだ盤に、順番に線を1本ずつ引きます。線は、となりあう点と点のあいだ（たてか、よこ）に引けます。",
    "引きたい線をタップするとえらばれ、もう一度タップすると引けます。",
    "線を引いて四角いはこの4辺がそろったら、そのはこは自分のもの。はこを取ったら、続けてもう1本引けます。",
    "3辺がそろったはこを作ると、次の人に取られてしまいます。なるべく作らないように引きましょう。",
    "全部のはこが取られたら終わり。はこをいちばん多く取った人の勝ちです。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームのはじめにランダムで決まります。",
  ],
  defaultOptions: { size: "medium" },
  createInitialState: (options, _seed, players, names) => createInitialState(options, players, names),
  applyAction,
  getTurn,
  getResult,
  Board,
  OptionsEditor,
});

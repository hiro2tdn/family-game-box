import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, SEAT_NAMES, type PaintAction, type PaintOptions, type PaintState } from "./engine";
import { OptionsEditor } from "./OptionsEditor";

export const paint = defineGame<PaintState, PaintAction, PaintOptions>({
  id: "paint",
  name: "いろぬり陣地",
  description: "色をえらんで自分の陣地をぬりかえ、となりの同じ色のマスをどんどん取りこむ陣取り。陣地がいちばん広い人の勝ち（2〜4人。足りない席は CPU）",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES,
  usesNames: true,
  howToPlay: [
    "みんな盤のすみからスタート。まるい印のあるところが自分のスタートで、しまもようのマスが陣地です。",
    "自分の番に、下の6色から1色えらびます。陣地がその色にかわり、となりにある同じ色のマスが陣地にくわわります（つながっていれば、どこまでも）。",
    "色のボタンの数字は、その色で増えるマスの数です。",
    "自分の今の色と、ほかの人の今の色はえらべません。ほかの人の陣地は取れません。",
    "だれのものでもないマスがなくなるか、1位の人にだれも追いつけなくなったら終わり。陣地のマスがいちばん多い人の勝ちです。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームのはじめにランダムで決まります。",
  ],
  defaultOptions: { size: "medium" },
  createInitialState,
  applyAction,
  getTurn,
  getResult,
  Board,
  OptionsEditor,
});

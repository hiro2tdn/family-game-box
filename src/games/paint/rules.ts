import { defineRules } from "../../platform/types";
import { cpuAction } from "./cpu";
import { applyAction, createInitialState, getResult, getTurn, SEAT_NAMES, type PaintAction, type PaintOptions, type PaintState } from "./engine";

/** paint のルール（画面を除く。テストからも読む） */
export const rules = defineRules<PaintState, PaintAction, PaintOptions>({
  id: "paint",
  name: "色ぬり陣地",
  category: "board",
  description: "色を選んで自分の陣地をぬりかえ、隣の同じ色のマスをどんどん取りこむ陣取り。陣地が一番広い人の勝ち",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    "みんな盤のすみからスタート。まるい印のあるところが自分のスタートで、しまもようのマスが陣地です。",
    "自分の番に、下の6色から1色えらびます。陣地がその色にかわり、隣にある同じ色のマスが陣地にくわわります（つながっていれば、どこまでも）。",
    "色のボタンの数字は、その色で増えるマスの数です。",
    "自分の今の色と、ほかの人の今の色は選べません。ほかの人の陣地は取れません。",
    "だれのものでもないマスがなくなるか、1位の人にだれも追いつけなくなったら終わり。陣地のマスが一番多い人の勝ちです。",
    "2人のときは、先にぬれる人が有利にならないように、後の人に少しおまけのマスがつきます（数に入っています）。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームの最初にランダムで決まります。",
  ],
  defaultOptions: { size: "medium" },
  createInitialState,
  applyAction,
  getTurn,
  getResult,
});

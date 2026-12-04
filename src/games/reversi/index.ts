import { defineGame } from "../../platform/types";
import { applyAction, createInitialState, COLOR_NAMES } from "./engine";
import { Board } from "./Board";
import { cpuAction } from "./cpu";
import type { ReversiAction, ReversiOptions, ReversiState } from "./types";

export const reversi = defineGame<ReversiState, ReversiAction, ReversiOptions>({
  id: "reversi",
  name: "リバーシ",
  description: "8×8マスの盤で、相手の石をはさんで自分の色に裏返していく2人対戦（ひとりなら CPU と対戦）",
  minPlayers: 1,
  maxPlayers: 2,
  seats: 2,
  cpuAction: (s, player, seed) => cpuAction(s, player, seed),
  playerNames: COLOR_NAMES,
  seatLabel: "あなたの色",
  howToPlay: [
    "くろとしろが1つずつ交互に石を置きます。くろが先です。",
    "相手の石を、縦・横・ななめのどれかで自分の石ではさめるマスにだけ置けます。置けるマスは光って見えます。",
    "はさんだ相手の石は、すべて自分の色に裏返ります。",
    "置けるところがないときは自動でパスになり、相手がもう一度打ちます。",
    "どちらも置けなくなったら終わり。石の多いほうが勝ちです（同じ数なら引き分け）。",
  ],
  defaultOptions: {},
  createInitialState: () => createInitialState(),
  applyAction,
  getTurn: (s) => s.turn,
  getResult: (s) =>
    s.result
      ? { winner: s.result.winner, reason: `${COLOR_NAMES[0]} ${s.result.counts[0]} 対 ${COLOR_NAMES[1]} ${s.result.counts[1]}` }
      : null,
  Board,
});

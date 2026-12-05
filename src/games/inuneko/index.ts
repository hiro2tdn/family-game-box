import { defineGame } from "../../platform/types";
import { applyAction, createInitialState, firstPlayer, TEAM_NAMES } from "./engine";
import { OptionsEditor } from "./OptionsEditor";
import { Board } from "./Board";
import { cpuAction } from "./cpu";
import type { InunekoAction, InunekoOptions, InunekoState } from "./types";

const REASONS = { catch: "王を捕まえた", try: "トライ成功", repetition: "同じ並びが3回現れました" } as const;

export const inuneko = defineGame<InunekoState, InunekoAction, InunekoOptions>({
  id: "inuneko",
  name: "いぬねこ将棋",
  category: "classic",
  description: "3×4マスの小さな盤で、いぬチームとねこチームが相手の王を捕まえにいく2人対戦（一人なら CPU と対戦）",
  minPlayers: 1,
  maxPlayers: 2,
  seats: 2,
  cpuAction: (s, player, seed) => cpuAction(s, player, seed),
  playerNames: TEAM_NAMES,
  howToPlay: [
    "3×4マスの盤で、いぬチームとねこチームが1手ずつ交互に指します。",
    "自分の番に、駒を1つ動かすか、持ち駒を空いているマスに打ちます。駒は、縁の三角の向きに1マスだけ動けます。",
    "相手の駒のマスに動くと、その駒を取って自分の持ち駒にできます。取った駒は自分のチームの動物になります。",
    "相手の王（むぎお・メインクーン）を取ったら勝ちです。",
    "自分の王が相手の陣地の一番奥の段まで進み、次の相手の番に取られなければ、それでも勝ちです。",
    "豆柴・マンチカンは、相手の一番奥の段まで進むと、柴犬・ラグドールに成長して動ける方向が増えます。",
    "同じ並び（駒の置き場所・持ち駒・番）が3回現れたら引き分けです。",
  ],
  defaultOptions: { first: "random" },
  createInitialState: (options, seed) => createInitialState(firstPlayer(options ?? { first: "dog" }, seed)),
  applyAction,
  getTurn: (s) => s.turn,
  getResult: (s) =>
    s.result ? { winner: s.result.winner, reason: REASONS[s.result.reason] } : null,
  Board,
  OptionsEditor,
});

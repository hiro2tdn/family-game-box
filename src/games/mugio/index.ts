import { defineGame } from "../../platform/types";
import { applyAction, BAG, createInitialState, DEFAULT_ROUNDS, getTurn, HUMAN_NAMES, MUGIO_BONUS, winnerSeats } from "./engine";
import { Board } from "./Board";
import { OptionsEditor } from "./OptionsEditor";
import type { MugioAction, MugioOptions, MugioState } from "./types";

export const mugio = defineGame<MugioState, MugioAction, MugioOptions>({
  id: "mugio",
  name: "むぎおのおやつ探し",
  description: "おやつ袋からカードをめくって、おやつを集めよう。カラスが2羽来たら床に落としちゃう！ もう1枚めくるか、やめて持ち帰るか（1〜4人。足りない分は CPU が入る）",
  minPlayers: 1,
  maxPlayers: 4,
  playerNames: HUMAN_NAMES,
  usesNames: true,
  howToPlay: [
    "人とCPUを合わせて2〜4人で遊びます（人は1〜4人。CPU の人数と、1人が番をする回数はゲームを選ぶ画面で選びます）。",
    "自分の番には、おやつ袋からカードを1枚ずつめくります。好きなときに「やめて持ち帰る」と、場のおやつ（ほね1点・クッキー2点・ささみ3点・ごちそう5点）が自分の点数になります。",
    "番は、点数の多い人から順にまわります。点数がいちばん少ない人が、その周の最後の番です（最後の番は点差を見て勝負できるので、負けている人に回します）。",
    "カラスは1羽目はだいじょうぶ。でも2羽目が来たら、場のおやつは床に落ちて番がおわります。",
    "床に落ちたおやつは、次に持ち帰った人がまとめてもらえます。ほかの人が落としたあとは大チャンス！",
    `むぎおが出ると、踊ってカラスを1羽追い払ってくれます。使わずに持ち帰ると${MUGIO_BONUS}点。`,
    `袋には全部で${Object.values(BAG).reduce((a, b) => a + b, 0)}枚（カラス${BAG.crow}羽・むぎお${BAG.mugio}枚）。残りのカラスの数を見ながら、もう1枚めくるか決めよう。全員が決まった回数ずつ番をしたら終わり。点数がいちばん多い人の勝ちです。`,
  ],
  defaultOptions: { cpus: 2, rounds: DEFAULT_ROUNDS },
  createInitialState: (options, seed, players, names) => createInitialState(options ?? { cpus: 2, rounds: DEFAULT_ROUNDS }, seed, players, names),
  applyAction,
  getTurn,
  getResult: (s) => {
    if (!s.result) return null;
    const winners = winnerSeats(s);
    return { winner: winners.length === 1 ? winners[0] : null, winners, reason: s.result.text };
  },
  Board,
  OptionsEditor,
});

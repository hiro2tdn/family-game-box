import { defineGame } from "../../platform/types";
import { applyAction, clampCpus, createInitialState, getTurn, HUMAN_NAMES, renderText, winnerSeats } from "./engine";
import { Board } from "./Board";
import { OptionsEditor } from "./OptionsEditor";
import type { MugioAction, MugioOptions, MugioState } from "./types";

export const mugio = defineGame<MugioState, MugioAction, MugioOptions>({
  id: "mugio",
  name: "むぎおは踊る",
  description: "おやつをつまみ食いしたむぎおを、だれがかくしている？ 2人とCPUでカードを出し合って探す、かくれんぼカードゲーム",
  minPlayers: 2,
  maxPlayers: 2,
  playerNames: HUMAN_NAMES,
  seatLabel: "あなたのキャラ",
  howToPlay: [
    "2人とCPU（1〜4人）で遊びます。カードを4枚ずつ配り、「スタート」を持っている人から順に1枚ずつ出します。",
    "「むぎお」のカードを持っている人は、むぎおをかくしている人です。だれが持っているかは、ほかの人にはわかりません。",
    "「むぎお」を最後の1枚として出せたら、むぎおは逃げきって踊りだします。むぎおを持っている人と「むぎおの味方」を出した人の勝ちです。",
    "「ずばり当てる」や「1枚くんくん」で、むぎおを持っている人を当てたら、それ以外のみんなの勝ちです（「当てられガード」を持っている人に「ずばり当てる」は効きません）。",
    "「1枚こうかん」「みんな次へ1枚」「前の人から1枚」でカードが動くので、むぎおもいつのまにか手元に来るかもしれません。",
    "カードの効果は自動で進みます。ほかの人の手札や、自分だけが知った情報は、それぞれのスマホにだけ出ます。",
  ],
  defaultOptions: { cpus: 2 },
  createInitialState: (options, seed) => createInitialState({ cpus: clampCpus(options?.cpus) }, seed),
  applyAction,
  getTurn,
  getResult: (s) => {
    if (!s.result) return null;
    const winners = winnerSeats(s);
    return { winner: winners.length === 1 ? winners[0] : null, winners, reason: renderText(s, s.result.text) };
  },
  Board,
  OptionsEditor,
});

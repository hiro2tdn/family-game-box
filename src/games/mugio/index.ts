import { defineGame } from "../../platform/types";
import { applyAction, createInitialState, getTurn, HUMAN_NAMES, renderText, winnerSeats } from "./engine";
import { Board } from "./Board";
import { OptionsEditor } from "./OptionsEditor";
import type { MugioAction, MugioOptions, MugioState } from "./types";

export const mugio = defineGame<MugioState, MugioAction, MugioOptions>({
  id: "mugio",
  name: "むぎおは踊る",
  description: "おやつをつまみ食いしたむぎおを、だれがかくしている？ カードを出し合って探す、かくれんぼカードゲーム（2〜6人。足りない分は CPU が入る）",
  minPlayers: 2,
  maxPlayers: 6,
  playerNames: HUMAN_NAMES,
  seatLabel: "あなたのキャラ",
  howToPlay: [
    "人とCPUを合わせて3〜6人で遊びます（人は2〜6人。CPU の人数は部屋の中の設定で選びます）。カードを4枚ずつ配り、「スタート」を持っている人から順に1枚ずつ出します。",
    "配るカードは毎回変わります。人数ごとに必ず入るカード（「スタート」「むぎお」「ずばり当てる」「当てられガード」など）に、ランダムなカードが加わります。入っているカードは、遊んでいる間「カードの説明」で見られます。",
    "「むぎお」のカードを持っている人は、むぎおをかくしている人です。だれが持っているかは、ほかの人にはわかりません。",
    "「むぎお」を最後の1枚として出せたら、むぎおは逃げきって踊りだします。むぎおを持っている人と「むぎおの味方」を出した人の勝ちです。",
    "「ずばり当てる」や「1枚くんくん」で、むぎおを持っている人を当てたら、それ以外のみんなの勝ちです（「当てられガード」を持っている人に「ずばり当てる」は効きません）。",
    "「1枚こうかん」「みんな次へ1枚」「前の人から1枚」でカードが動くので、むぎおもいつのまにか手元に来るかもしれません。",
    "カードの効果は自動で進みます。ほかの人の手札や、自分だけが知った情報は、それぞれのスマホにだけ出ます。",
  ],
  defaultOptions: { cpus: 2 },
  createInitialState: (options, seed, players) => createInitialState(options ?? { cpus: 2 }, seed, players),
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

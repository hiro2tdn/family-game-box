import { defineGame } from "../../platform/types";
import { applyAction, createInitialState, getTurn, HUMAN_NAMES, renderText, winnerSeats } from "./engine";
import { Board } from "./Board";
import { OptionsEditor } from "./OptionsEditor";
import type { MugioAction, MugioOptions, MugioState } from "./types";

export const mugio = defineGame<MugioState, MugioAction, MugioOptions>({
  id: "mugio",
  name: "むぎおは踊る",
  description: "おやつをつまみ食いしたむぎおを、誰が隠している？ カードを出し合って探す、かくれんぼカードゲーム（1〜5人。足りない分は CPU が入る）",
  minPlayers: 1,
  maxPlayers: 5,
  playerNames: HUMAN_NAMES,
  usesNames: true,
  howToPlay: [
    "人とCPUを合わせて3〜5人で遊びます（人は1〜5人。CPU の人数は部屋の中の設定で選びます）。カードを4枚ずつ配り、「スタート」を持っている人から順に1枚ずつ出します。",
    "配るカードは毎回変わります。人数ごとに必ず入るカード（「スタート」「むぎお」「ずばり当てる」「当てられガード」など）に、ランダムなカードが加わります。入っているカードは、遊んでいる間「カードの説明」で見られます。",
    "「むぎお」のカードを持っている人は、むぎおを隠している人です。誰が持っているかは、他の人には分かりません。",
    "「むぎお」を最後の1枚として出せたら、むぎおは逃げ切って踊りだします。むぎおを持っている人と「むぎおの味方」を出した人の勝ちです。",
    "「ずばり当てる」や「1枚くんくん」で、むぎおを持っている人を当てたら、それ以外のみんなの勝ちです（「当てられガード」を持っている人に「ずばり当てる」は効きません）。",
    "「1枚交換」では、自分の選んだ1枚と相手の手札のランダムな1枚を取りかえます。「1枚もらう」では、相手の手札からランダムに1枚もらいます。むぎおを押しつけたり、いつの間にかむぎおが手元に来たりするかもしれません。",
    "カードの効果は自動で進みます。他の人の手札や、自分だけが知った情報は、それぞれのスマホにだけ出ます。見たり渡したりして分かっている相手のカードは、分からなくなるまで表で出ます。",
  ],
  defaultOptions: { cpus: 2 },
  createInitialState: (options, seed, players, names) => createInitialState(options ?? { cpus: 2 }, seed, players, names),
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

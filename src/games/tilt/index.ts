import { defineGame } from "../../platform/types";
import { applyAction, createInitialState, getResult, HUMAN_NAMES } from "./engine";
import { Board } from "./Board";
import { OptionsEditor } from "./OptionsEditor";
import { askSensor } from "./sensor";
import type { TiltAction, TiltOptions, TiltState } from "./types";

export const tilt = defineGame<TiltState, TiltAction, TiltOptions>({
  id: "tilt",
  name: "ころころレース",
  category: "action",
  description: "スマホを傾けてボールを転がすレース。ひとまわりの道を3周した人の勝ち。「？」の箱でアイテム（ダッシュ・うんち・かみなり）がもらえるよ",
  minPlayers: 1,
  maxPlayers: 4,
  playerNames: HUMAN_NAMES,
  usesNames: true,
  howToPlay: [
    "みんな同じコースで、同時によーいドン。スマホを地面と水平に持って、傾けるとボールがころがります。",
    "コースはひとまわりの道。白黒のスタート・ゴールの線（むぎおが待っています）から右へ進み、ぐるっと3周した人の勝ち。逆まわりでは周回になりません。",
    "道の外の草むらに出ると、とても遅くなります。その外の森には入れません。",
    "「？」の箱を通るとアイテムが1つもらえます（持てるのは1つ。持っているあいだは箱を取れません）。右下のボタンで使います。ダッシュ：ビューンと速くなる。うんち：後ろに落とします（落とした人の色の輪がつきます）。ほかの人がふむと少しおそくなります。自分のうんちはふみません。かみなり：自分より前を走っている人みんなに落ち、その場で止まって4秒おそくなり、持っていたアイテムもなくなります。後ろを走っている人ほど、かみなりが出やすいです。",
    "コースは3つ。コースごとに違うしかけがあります。はらっぱ：広い道に黄色いダッシュ板。乗ると矢印の向きにビューン。氷の湖：水色の氷はつるつるで、ほとんど曲がれずにすべっていきます。くいの森：せまい道に赤いくいがいっぱい。当たるとはね返ります。",
    "ほかの人のボールも見えます。1人で遊ぶときはタイムアタック。ゴールすると、みんなの記録（草むらにいた時間など）が出ます。",
    "傾きセンサーが使えないときは、画面を指で引っぱっても転がせます。画面の自動回転はオフにしておくと遊びやすいです。",
  ],
  defaultOptions: { course: "meadow" },
  createInitialState: (options, seed, players, names) => createInitialState(options ?? { course: "meadow" }, seed, players, names),
  applyAction,
  // みんなが同時に動くので、番はない
  getTurn: () => -1,
  quietAction: (a) => a?.type === "pos",
  getResult,
  Board,
  OptionsEditor,
  // ゲーム選択の「準備OK」を押したときに、傾きセンサーの許可を聞く（iPhone はボタンを押したときにしか聞けない）
  prepare: askSensor,
});

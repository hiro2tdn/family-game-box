import { defineGame } from "../../platform/types";
import { applyAction, createInitialState, getResult, HUMAN_NAMES } from "./engine";
import { Board } from "./Board";
import { OptionsEditor } from "./OptionsEditor";
import type { TiltAction, TiltOptions, TiltState } from "./types";

export const tilt = defineGame<TiltState, TiltAction, TiltOptions>({
  id: "tilt",
  name: "ころころボール",
  description: "スマホを水平に持って傾けて、ボールをころがそう。くねくね道を進んで（細い近道もあるよ）、むぎおが待つ穴に先に入れた人の勝ち（1〜6人。みんな同時に）",
  minPlayers: 1,
  maxPlayers: 6,
  playerNames: HUMAN_NAMES,
  usesNames: true,
  howToPlay: [
    "みんな同じコースで、同時によーいドン。スマホを地面と水平に持って、傾けるとボールがころがります。",
    "空に浮かぶくねくね道を通って、上のゴールをめざします。道からはみ出すと落ちて、スタートからやり直し。",
    "木の橋は近道。早く進めるけれど細いので落ちやすい。たくさん近道できる橋ほど細くなります。むずかしいコースほど道がせまくなります。",
    "むぎおの横の穴に、いちばん先に入れた人の勝ち。勢いがつきすぎると穴の上を通りすぎるので、そっと入れよう。",
    "ほかの人のボールも、うすく見えます。1人で遊ぶときはタイムアタック。",
    "傾きセンサーが使えないときは、画面を指で引っぱっても転がせます。画面の自動回転はオフにしておくと遊びやすいです。",
  ],
  defaultOptions: { level: "normal" },
  createInitialState: (options, seed, players, names) => createInitialState(options ?? { level: "normal" }, seed, players, names),
  applyAction,
  // みんなが同時に動くので、番はない
  getTurn: () => -1,
  quietAction: (a) => a?.type === "pos",
  getResult,
  Board,
  OptionsEditor,
});

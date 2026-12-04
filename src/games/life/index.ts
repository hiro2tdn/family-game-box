import { defineGame } from "../../platform/types";
import { applyAction, createInitialState, getTurn, GOAL_BONUS, HUMAN_NAMES, START_MONEY, winnerSeats } from "./engine";
import { Board } from "./Board";
import { OptionsEditor } from "./OptionsEditor";
import type { LifeAction, LifeOptions, LifeState } from "./types";

export const life = defineGame<LifeState, LifeAction, LifeOptions>({
  id: "life",
  name: "じんせいすごろく",
  description: "サイコロをふって、すごろくでおとなの人生を旅しよう。ゴールしたとき、いちばんお金持ちの人の勝ち（1〜4人。足りない分は CPU が入って最大4人）",
  minPlayers: 1,
  maxPlayers: 4,
  playerNames: HUMAN_NAMES,
  usesNames: true,
  howToPlay: [
    "人とCPUを合わせて2〜4人で遊びます（CPU の人数は部屋の中の設定で選びます。はじめは全部で4人になる人数）。",
    `始めにくじで「しごと」が決まります。しごとで給料がちがいます。お金は${START_MONEY}万円からスタート。`,
    "自分の番には「サイコロをふる」を押すだけ。出た目だけ進み、止まったマスのことが起きます（お金がふえる・へる、みんなからお祝い、など）。",
    "「給料日」のマスは、止まらなくても通りすぎるだけで給料がもらえます。",
    `ゴールした順に ${GOAL_BONUS.map((b) => `${b}万円`).join("・")} のボーナス。全員ゴールしたら終わり。お金がいちばん多い人の勝ちです。`,
  ],
  defaultOptions: { cpus: 3 },
  createInitialState: (options, seed, players, names) => createInitialState(options ?? { cpus: 3 }, seed, players, names),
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

import { labelOf, partyBase, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import type { GameResult } from "../../platform/types";
import { DIGITS } from "./digits";

/**
 * 「声で言う」（円周率チャレンジ）：円周率の続きを声に出して言い、何桁まで言えるかを競う。
 * 同じ部屋で遊ぶと声が混ざるので、1人ずつ順番に言う。挑戦は1人1回。
 * 声の聞き取りと判定はその人のスマホでして（hear.ts）、言い終わるごとに、どこまで合っていたかを送る
 */

/** この回数まちがえたら終わり（聞きまちがいもあるので、1回では終わらない） */
export const MISSES = 3;

export interface Run {
  /** 言えた桁の数 */
  reach: number;
  /** 最後に聞こえた、違う数字（全部言えたなら null） */
  heard: string | null;
  /** 数字のボタンを使った（マイクを使えないとき） */
  typed: boolean;
}
export interface PiVoiceState extends PartyBase {
  /** 今の番の席 */
  turn: number;
  /** 終わった挑戦（席の順に挑戦するので、runs[席]。まだの席の分はない） */
  runs: Run[];
  /** 今の挑戦で言えた桁の数・まちがえた回数・ボタンを使ったか */
  reach: number;
  misses: number;
  typed: boolean;
}
/**
 * to は今までに言えた桁の数。wrong は違う数字が聞こえたとき、その数字。misses はこれを入れたまちがいの回数
 * （同じ数字を続けてまちがえても別の操作になるように。まったく同じ操作は、サーバーが二度押しとして捨てる）
 */
export interface PiVoiceAction {
  type: "say";
  to: number;
  wrong: string | null;
  misses: number;
  typed: boolean;
}

export const isOver = (s: PiVoiceState): boolean => s.runs.length >= s.players;

/** 選んだ答え方が「声で言う」のときのルール（rules.ts から呼ぶ） */
export const voiceRules = {
  createInitialState: (_seed: number, players: number, names: string[]): PiVoiceState => {
    const base = partyBase(players, names, 1);
    return { ...base, turn: 0, runs: [], reach: 0, misses: 0, typed: false };
  },
  ...turnRules<PiVoiceState, PiVoiceAction>(isOver, (s, a) => {
    if (a?.type !== "say" || !Number.isInteger(a.to) || a.to < s.reach || a.to > DIGITS) return { ok: false, reason: "その操作はできません" };
    if (a.wrong !== null && !(typeof a.wrong === "string" && /^\d$/.test(a.wrong))) return { ok: false, reason: "その操作はできません" };
    const misses = s.misses + (a.wrong !== null ? 1 : 0);
    if (a.misses !== misses) return { ok: false, reason: "その操作はできません" };
    const typed = s.typed || a.typed === true;
    if (misses < MISSES && a.to < DIGITS) return { ok: true, state: { ...s, reach: a.to, misses, typed } };
    const runs = [...s.runs, { reach: a.to, heard: a.wrong, typed }];
    return { ok: true, state: { ...s, runs, turn: runs.length, reach: 0, misses: 0, typed: false } };
  }),
  // 合っている間は何度も送るので鳴らさない（音がマイクに入らないように）
  quietAction: (a: PiVoiceAction): boolean => a.wrong === null && a.to < DIGITS,
  getResult: (s: PiVoiceState): GameResult | null =>
    isOver(s)
      ? rankResult(
          s.runs.map((r) => r.reach),
          (i) => labelOf(s.names, i),
          "桁",
          "1回勝負",
        )
      : null,
  cpuAction: (s: PiVoiceState, seed: number): PiVoiceAction => {
    const rand = seededRandom(seed);
    const to = Math.min(DIGITS, s.reach + Math.floor(rand() * 12));
    const wrong = rand() < 0.5 ? String(Math.floor(rand() * 10)) : null;
    return { type: "say", to, wrong, misses: s.misses + (wrong !== null ? 1 : 0), typed: false };
  },
};

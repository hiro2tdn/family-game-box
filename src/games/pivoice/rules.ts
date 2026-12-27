import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { DIGITS } from "../pi/digits";

/**
 * 円周率ボイス：円周率の続きを声に出して言い、何桁まで言えるかを競う。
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
/** to は今までに言えた桁の数。wrong は違う数字が聞こえたとき、その数字 */
export interface PiVoiceAction {
  type: "say";
  to: number;
  wrong: string | null;
  typed: boolean;
}

export const isOver = (s: PiVoiceState): boolean => s.runs.length >= s.players;

export const rules = defineRules<PiVoiceState, PiVoiceAction, Record<string, never>>({
  id: "pivoice",
  name: "円周率ボイス",
  description: "3.14159… の続きを、マイクに向かって声に出す。何桁まで言えるかな",
  category: "deduce",
  howToPlay: [
    "自分の番になったらマイクのボタンを押し、円周率の続きを「いち、よん、いち、ご…」と1つずつ声に出します。",
    "合っている数字が画面に並びます。声が途切れても、続きから言えば大丈夫。少し前から言い直すこともできます。",
    `${MISSES}回まちがえるまで続けられます。聞きまちがいもあるので、2回までは同じ桁から言い直せます。`,
    "挑戦は1人1回。一番多くの桁を言えた人の勝ちです。",
    "マイクを使えないときは、数字のボタンでも遊べます。声の聞き取りにはスマホ（ブラウザ）の機能を使います。",
    PARTY_HOWTO,
  ],
  ...partyRules(1),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names, 1);
    return { ...base, turn: 0, runs: [], reach: 0, misses: 0, typed: false };
  },
  ...turnRules<PiVoiceState, PiVoiceAction>(isOver, (s, a) => {
    if (a?.type !== "say" || !Number.isInteger(a.to) || a.to < s.reach || a.to > DIGITS) return { ok: false, reason: "その操作はできません" };
    if (a.wrong !== null && !(typeof a.wrong === "string" && /^\d$/.test(a.wrong))) return { ok: false, reason: "その操作はできません" };
    const misses = s.misses + (a.wrong !== null ? 1 : 0);
    const typed = s.typed || a.typed === true;
    if (misses < MISSES && a.to < DIGITS) return { ok: true, state: { ...s, reach: a.to, misses, typed } };
    const runs = [...s.runs, { reach: a.to, heard: a.wrong, typed }];
    return { ok: true, state: { ...s, runs, turn: runs.length, reach: 0, misses: 0, typed: false } };
  }),
  // 合っている間は何度も送るので鳴らさない（音がマイクに入らないように）
  quietAction: (a) => a.wrong === null && a.to < DIGITS,
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          s.runs.map((r) => r.reach),
          (i) => labelOf(s.names, i),
          "桁",
          "1回勝負",
        )
      : null,
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    const to = Math.min(DIGITS, s.reach + Math.floor(rand() * 12));
    return { type: "say", to, wrong: rand() < 0.5 ? String(Math.floor(rand() * 10)) : null, typed: false };
  },
});

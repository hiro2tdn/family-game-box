import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { DIGITS } from "../pi/digits";

/**
 * 円周率となえ：円周率の続きを声に出して言い、何桁まで言えるかを競う。
 * 同じ部屋で遊ぶと声が混ざるので、1人ずつ順番に言う。1人2回で、よい方が記録。
 * 2回目は逆の順番にする（あとの人ほど、ほかの人の声を聞けて有利になるのをならす）。
 * 声の聞き取りと判定はその人のスマホでして（hear.ts）、言い終わるごとに、どこまで合っていたかを送る
 */

/** 1人が挑戦する回数 */
export const TRIES = 2;
/** この回数まちがえたら、その回は終わり（聞きまちがいもあるので、1回では終わらない） */
export const MISSES = 3;

export interface Run {
  /** 言えた桁の数 */
  reach: number;
  /** 最後に聞こえた、違う数字（自分でやめた・全部言えたなら null） */
  heard: string | null;
  /** 数字のボタンを使った（マイクを使えないとき） */
  typed: boolean;
}
export interface PiVoiceState extends PartyBase {
  /** 今の番の席 */
  turn: number;
  /** 終わった挑戦（順番の通り。席は seatOf で決まる） */
  runs: Run[];
  /** 今の挑戦で言えた桁の数・まちがえた回数・ボタンを使ったか */
  reach: number;
  misses: number;
  typed: boolean;
}
/** to は今までに言えた桁の数。wrong は違う数字が聞こえたとき、その数字。stop は自分で終わりにする */
export interface PiVoiceAction {
  type: "say";
  to: number;
  wrong: string | null;
  typed: boolean;
  stop: boolean;
}

/** n 番目（0 から）の挑戦をする席：1回目は席の順、2回目は逆の順 */
export const seatOf = (players: number, n: number): number => {
  const i = n % players;
  return Math.floor(n / players) % 2 === 0 ? i : players - 1 - i;
};
export const isOver = (s: PiVoiceState): boolean => s.runs.length >= s.players * TRIES;
/** 席 seat の、終わった挑戦（1回目から） */
export const runsOf = (s: PiVoiceState, seat: number): Run[] => s.runs.filter((_, n) => seatOf(s.players, n) === seat);
/** 席 seat の一番よい挑戦（まだなら null） */
export const bestOf = (s: PiVoiceState, seat: number): Run | null =>
  runsOf(s, seat).reduce<Run | null>((a, r) => (a === null || r.reach > a.reach ? r : a), null);

export const rules = defineRules<PiVoiceState, PiVoiceAction, Record<string, never>>({
  id: "pivoice",
  name: "円周率となえ",
  description: "3.14159… の続きを、マイクに向かって声に出す。何桁まで言えるかな",
  category: "deduce",
  howToPlay: [
    "自分の番になったらマイクのボタンを押し、円周率の続きを「いち、よん、いち、ご…」と1つずつ声に出します。",
    "合っている数字が画面に並びます。声が途切れても、続きから言えば大丈夫。少し前から言い直すこともできます。",
    `${MISSES}回まちがえるか、「ここまで」を押すと終わり。聞きまちがいもあるので、2回までは言い直せます。`,
    `1人${TRIES}回ずつ挑戦して、よい方が記録。一番多くの桁を言えた人の勝ちです。${TRIES}回目は逆の順番で回ります。`,
    "マイクを使えないときは、数字のボタンでも遊べます。声の聞き取りにはスマホ（ブラウザ）の機能を使います。",
    PARTY_HOWTO,
  ],
  ...partyRules(1),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names, 1);
    return { ...base, turn: seatOf(base.players, 0), runs: [], reach: 0, misses: 0, typed: false };
  },
  ...turnRules<PiVoiceState, PiVoiceAction>(isOver, (s, a) => {
    if (a?.type !== "say" || !Number.isInteger(a.to) || a.to < s.reach || a.to > DIGITS) return { ok: false, reason: "その操作はできません" };
    if (a.wrong !== null && !(typeof a.wrong === "string" && /^\d$/.test(a.wrong))) return { ok: false, reason: "その操作はできません" };
    const misses = s.misses + (a.wrong !== null ? 1 : 0);
    const typed = s.typed || a.typed === true;
    if (a.stop !== true && misses < MISSES && a.to < DIGITS) return { ok: true, state: { ...s, reach: a.to, misses, typed } };
    const runs = [...s.runs, { reach: a.to, heard: a.wrong, typed }];
    return { ok: true, state: { ...s, runs, turn: seatOf(s.players, runs.length), reach: 0, misses: 0, typed: false } };
  }),
  // 合っている間は何度も送るので鳴らさない（音がマイクに入らないように）
  quietAction: (a) => a.wrong === null && !a.stop && a.to < DIGITS,
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          Array.from({ length: s.players }, (_, i) => bestOf(s, i)?.reach ?? 0),
          (i) => labelOf(s.names, i),
          "桁",
          `${TRIES}回のうち、よい方`,
        )
      : null,
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    const to = Math.min(DIGITS, s.reach + Math.floor(rand() * 12));
    return { type: "say", to, wrong: rand() < 0.5 ? String(Math.floor(rand() * 10)) : null, typed: false, stop: false };
  },
});

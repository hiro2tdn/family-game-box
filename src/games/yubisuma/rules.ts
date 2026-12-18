import { randInt } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partlyChosen, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * 指スマ（いっせーの）：みんな同時に、親指を0〜（残っている手の数）本上げる。
 * 言う番の人は、みんなの上がる親指の合計も予想して言う。当たったら片手を下ろせる。両手とも下ろした人の勝ち。
 * 言う番の回数をそろえるため、だれかが両手を下ろしても、その周の最後の人まで続ける（同じ周で下ろした人はみんな勝ち）
 */
export const HANDS = 2;
/** これだけ周を回っても決まらなければ、下ろした手の数で決める（終わらないゲームにしない） */
export const MAX_CYCLES = 15;

export interface YubiState extends PartyBase {
  /** 席ごとの残りの手の数 */
  hands: number[];
  /** 言う番の席 */
  caller: number;
  /** 言った回数（席ごと） */
  calls: number[];
  /** 今の回で上げる親指（まだなら null） */
  ups: (number | null)[];
  /** 言う番の人が言った数（まだなら null） */
  call: number | null;
  /** 前の回の結果 */
  last: { caller: number; call: number; ups: number[]; total: number; hit: boolean } | null;
}
export type YubiAction = { type: "show"; up: number; call?: number };

/** 合計の一番大きい数（みんなの残りの手の合計） */
export const maxTotal = (s: YubiState) => s.hands.reduce((a, b) => a + b, 0);

/** 終わりか：周の終わり（みんなが同じ回数言った）に、両手を下ろした人がいる。または周の上限 */
export function isOver(s: YubiState): boolean {
  const even = s.calls.every((c) => c === s.calls[0]);
  return even && (s.hands.some((h) => h === 0) || s.calls[0] >= MAX_CYCLES);
}

/** 今の回で、まだ出していない席 */
export const actorsOf = (s: YubiState): number[] => (isOver(s) ? [] : s.ups.flatMap((u, i) => (u === null ? [i] : [])));

export const rules = defineRules<YubiState, YubiAction, Record<string, never>>({
  id: "yubisuma",
  name: "指スマ",
  category: "classic",
  description: "「いっせーの」でみんな親指を上げる。上がる親指の合計をぴったり当てたら片手を下ろせる。両手とも下ろせたら勝ち",
  howToPlay: [
    "みんな同時に、上げる親指の数（0本・1本・2本）を選びます。言う番の人は、みんなの親指の合計が何本になるかも予想して言います。",
    "合計がぴったり当たったら、言った人は片手を下ろせます（次からは親指を1本までしか上げられません）。言う番は1人ずつ順番に回ります。",
    "両手とも下ろせたら勝ち。言う回数が同じになるように、だれかが下ろしてもその周の最後の人まで続けます（同じ周で下ろした人はみんな勝ち）。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, hands: Array(base.players).fill(HANDS), caller: 0, calls: Array(base.players).fill(0), ups: Array(base.players).fill(null), call: null, last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type !== "show" || !Number.isInteger(a.up)) return { ok: false, reason: "その操作はできません" };
    if (s.ups[player] !== null) return { ok: false, reason: "もう出しました" };
    if (a.up < 0 || a.up > s.hands[player]) return { ok: false, reason: "その数は上げられません" };
    const isCaller = player === s.caller;
    if (isCaller && (!Number.isInteger(a.call) || a.call! < 0 || a.call! > maxTotal(s))) return { ok: false, reason: "合計の予想を選んでね" };
    if (!isCaller && a.call !== undefined) return { ok: false, reason: "言うのは番の人だけです" };
    const ups = s.ups.map((u, i) => (i === player ? a.up : u));
    const call = isCaller ? a.call! : s.call;
    if (ups.some((u) => u === null) || call === null) return { ok: true, state: { ...s, ups, call } };
    // みんな出した：合計を見る
    const shown = ups as number[];
    const total = shown.reduce((x, y) => x + y, 0);
    const hit = total === call;
    const hands = s.hands.map((h, i) => (i === s.caller && hit ? h - 1 : h));
    const calls = s.calls.map((c, i) => (i === s.caller ? c + 1 : c));
    return {
      ok: true,
      state: {
        ...s,
        hands,
        calls,
        caller: nextSeat(s, s.caller),
        ups: Array(s.players).fill(null),
        call: null,
        last: { caller: s.caller, call, ups: shown, total, hit },
      },
    };
  },
  getTurn: () => -1,
  // 上げる数（と予想）は、みんなが出すまでサーバーが預かる
  secretChoices: (s) => !isOver(s) && partlyChosen(s.ups.map((u) => u !== null)),
  getActors: actorsOf,
  getResult: (s) =>
    isOver(s) ? rankResult(s.hands.map((h) => HANDS - h), (i) => labelOf(s.names, i), "本", s.hands.some((h) => h === 0) ? "両手を下ろした！" : `${MAX_CYCLES}周で決まらず、下ろした手の数で決めました`) : null,
  // CPU：上げる数はランダム。言う番なら、自分の数＋ほかの人の手の半分くらいを予想する
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const up = randInt(rand, 0, s.hands[p]);
    if (p !== s.caller) return { type: "show", up };
    const others = maxTotal(s) - s.hands[p];
    const guess = up + Math.round(others / 2 + (rand() - 0.5) * 1.6);
    return { type: "show", up, call: Math.max(up, Math.min(up + others, guess)) };
  },
});

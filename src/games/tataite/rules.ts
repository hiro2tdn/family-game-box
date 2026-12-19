import { labelOf, partlyChosen, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { hideSeed } from "../../platform/kit/hide";

/**
 * たたいてかぶってジャンケンポン：2人ずつ勝負する（総当たり。2人は5回）。ジャンケンで勝った人は「たたく」、負けた人は「かぶる」を早く押す。
 * 勝った人が、負けた人がかぶるより早くたたけたら1点。かぶるのが早ければセーフで、もう一度ジャンケン。
 * 負けた人が「たたく」を押したり、勝った人が「かぶる」を押したりするのはまちがい（負けた人のまちがいは相手の1点）。
 * 早さは、それぞれのスマホで「ジャンケンの結果が出てから押すまでの時間」（ms）で比べる
 */
export const HANDS = ["グー", "チョキ", "パー"] as const;
/** 押せる時間（ms） */
export const ACT_MS = 2500;
/** 1回の勝負で、ジャンケンをする一番多い回数（だれも点を取らなければ引き分け） */
export const MAX_TRIES = 6;

export function boutsOf(players: number): [number, number][] {
  if (players === 2) return [[0, 1], [1, 0], [0, 1], [1, 0], [0, 1]];
  const out: [number, number][] = [];
  for (let a = 0; a < players; a++) for (let b = a + 1; b < players; b++) out.push([a, b]);
  // となりあう勝負に同じ人が続けて出すぎないように並べかえ（3人：01 12 02、4人：01 23 02 13 03 12）
  return players === 3
    ? [out[0], out[2], out[1]]
    : [out[0], out[5], out[1], out[4], out[2], out[3]];
}

export type Act = "hit" | "cover";
export interface TataiteState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  bout: number;
  tries: number;
  /** 勝負している2人のジャンケンの手（まだなら null） */
  hands: [number | null, number | null];
  /**
   * ジャンケンの勝ち負けが決まったあとの、2人の押したボタン（まだなら null、押さなかったら act が null。
   * 状態は JSON で送るので undefined は使わない）。ジャンケンの途中は全体が null
   */
  acts: [{ act: Act | null; ms: number } | null, { act: Act | null; ms: number } | null] | null;
  points: number[];
  /** 直前のジャンケン（あいこも）と、直前の「たたく・かぶる」の結果（画面で見せる） */
  last: { bout: number; hands: [number, number]; result: "draw" | "hit" | "safe" | "foul" | "none" | null; scorer: number | null } | null;
}
export type TataiteAction = { type: "hand"; hand: number } | { type: "act"; act: Act | null; ms: number };

export const isOver = (s: TataiteState) => s.bout >= boutsOf(s.players).length;
export const pairOf = (s: TataiteState) => boutsOf(s.players)[Math.min(s.bout, boutsOf(s.players).length - 1)];
/** ジャンケンの勝ち（0 なら a の勝ち、1 なら b の勝ち、-1 はあいこ） */
export const rpsWinner = (a: number, b: number) => (a === b ? -1 : (a + 1) % 3 === b ? 0 : 1);

function nextBout(s: TataiteState, points: number[], last: TataiteState["last"]): TataiteState {
  return { ...s, bout: s.bout + 1, tries: 0, hands: [null, null], acts: null, points, last };
}

export const rules = defineRules<TataiteState, TataiteAction, Record<string, never>>({
  id: "tataite",
  name: "たたいてかぶってジャンケンポン",
  category: "action",
  description: "ジャンケンで勝ったら「たたく」、負けたら「かぶる」を早く押す。かぶるより早くたたけたら1点",
  howToPlay: [
    "2人ずつ勝負します（みんなと1回ずつ。2人のときは5回）。まずジャンケンの手を選びます。",
    "ジャンケンに勝った人は「たたく」、負けた人は「かぶる」をすばやく押します。かぶるより早くたたけたら、たたいた人に1点。かぶるのが早ければセーフで、もう一度ジャンケンです。",
    "負けた人が「たたく」を押したら、まちがいで相手に1点。点の多い人の勝ち。早さは、それぞれのスマホで「結果が出てから押すまでの時間」で比べます。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, bout: 0, tries: 0, hands: [null, null], acts: null, points: Array(base.players).fill(0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    const pair = pairOf(s);
    const k = pair.indexOf(player);
    if (k < 0) return { ok: false, reason: "この勝負は見る番です" };
    if (a?.type === "hand") {
      if (s.acts !== null || s.hands[k] !== null) return { ok: false, reason: "今は手を出せません" };
      if (!Number.isInteger(a.hand) || a.hand < 0 || a.hand > 2) return { ok: false, reason: "その手はありません" };
      const hands: [number | null, number | null] = k === 0 ? [a.hand, s.hands[1]] : [s.hands[0], a.hand];
      if (hands[0] === null || hands[1] === null) return { ok: true, state: { ...s, hands } };
      const w = rpsWinner(hands[0], hands[1]);
      if (w >= 0) return { ok: true, state: { ...s, hands, acts: [null, null], last: { bout: s.bout, hands: [hands[0], hands[1]], result: null, scorer: null } } };
      // あいこ：もう一度（回数を使いきったら引き分け）
      const tries = s.tries + 1;
      const last = { bout: s.bout, hands: [hands[0], hands[1]] as [number, number], result: "draw" as const, scorer: null };
      if (tries >= MAX_TRIES) return { ok: true, state: nextBout(s, s.points, { ...last, result: "none" }) };
      return { ok: true, state: { ...s, tries, hands: [null, null], last } };
    }
    if (a?.type === "act") {
      if (s.acts === null || s.acts[k] !== null) return { ok: false, reason: "今は押せません" };
      if (!(a.act === null || a.act === "hit" || a.act === "cover") || typeof a.ms !== "number" || !Number.isFinite(a.ms)) return { ok: false, reason: "その操作はできません" };
      const tap = { act: a.act, ms: Math.round(Math.max(0, Math.min(ACT_MS, a.ms))) };
      const acts: TataiteState["acts"] = k === 0 ? [tap, s.acts[1]] : [s.acts[0], tap];
      if (acts[0] === null || acts[1] === null) return { ok: true, state: { ...s, acts } };
      const w = rpsWinner(s.hands[0]!, s.hands[1]!) === 0 ? 0 : 1;
      const win = acts[w]!;
      const lose = acts[w === 0 ? 1 : 0]!;
      const winner = pair[w];
      const hands: [number, number] = [s.hands[0]!, s.hands[1]!];
      let result: "hit" | "safe" | "foul";
      if (lose.act === "hit") result = "foul";
      else if (win.act === "hit" && (lose.act !== "cover" || win.ms < lose.ms || (win.ms === lose.ms && seededRandom(mixSeed(s.seed, 800 + s.bout * 10 + s.tries))() < 0.5))) result = "hit";
      else result = "safe";
      if (result !== "safe") {
        const points = s.points.map((v, p) => v + (p === winner ? 1 : 0));
        return { ok: true, state: nextBout(s, points, { bout: s.bout, hands, result, scorer: winner as number | null }) };
      }
      const tries = s.tries + 1;
      const last = { bout: s.bout, hands, result, scorer: null };
      if (tries >= MAX_TRIES) return { ok: true, state: nextBout(s, s.points, { ...last, result: "none" }) };
      return { ok: true, state: { ...s, tries, hands: [null, null], acts: null, last } };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  getTurn: () => -1,
  // ジャンケンの手と「たたく／かぶる」は、2人とも出すまでサーバーが預かる（相手の手を見てから出せない）
  secretChoices: (s) =>
    !isOver(s) && (s.acts === null ? partlyChosen(s.hands.map((h) => h !== null)) : partlyChosen(s.acts.map((a) => a !== null))),
  getActors: (s) => {
    if (isOver(s)) return [];
    const pair = pairOf(s);
    return pair.filter((_p, k) => (s.acts === null ? s.hands[k] === null : s.acts[k] === null));
  },
  view: hideSeed,
  getResult: (s) => (isOver(s) ? rankResult(s.points, (i) => labelOf(s.names, i), "点", "たたいた回数") : null),
  // CPU（テスト用）：手はばらばら。結果が出たら、たいてい正しいほうを押す
  cpuAction: (s, player, seed) => {
    const rand = seededRandom(seed);
    if (s.acts === null) return { type: "hand", hand: Math.floor(rand() * 3) };
    const k = pairOf(s).indexOf(player);
    const w = rpsWinner(s.hands[0]!, s.hands[1]!);
    const right: Act = k === w ? "hit" : "cover";
    return { type: "act", act: rand() < 0.9 ? right : right === "hit" ? "cover" : "hit", ms: Math.round(250 + rand() * 900) };
  },
});

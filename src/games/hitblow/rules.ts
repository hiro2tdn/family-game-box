import { pick } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom, shuffled } from "../../platform/random";
import { defineRules } from "../../platform/types";
import { hideSeed } from "../../platform/kit/hide";

/**
 * ヒット＆ブロー：かくれた3けたの数（0〜9、同じ数字は使わない）を、全員で交互に予想する（答えは1つで、みんな同じ）。
 * 予想すると「数字も場所も同じ（ヒット）」と「数字だけ同じ（ブロー）」の数が出て、全員に見える。先に当てた人の勝ち。
 * 先の番の人が有利にならないように、誰かが当てても、その周の残りの人まで予想できる（当てた人がみんな勝ち）
 */
export const DIGITS = 3;
/** この周まで誰も当てなければ引き分け */
export const MAX_LAPS = 10;
export const answerOf = (seed: number) => shuffled([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], seededRandom(seed)).slice(0, DIGITS);
export function judge(answer: readonly number[], guess: readonly number[]): { hit: number; blow: number } {
  const hit = guess.filter((g, i) => answer[i] === g).length;
  const blow = guess.filter((g) => answer.includes(g)).length - hit;
  return { hit, blow };
}

export interface Guess {
  seat: number;
  guess: number[];
  hit: number;
  blow: number;
}
export interface HitBlowState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  turn: number;
  guesses: Guess[];
}
export type HitBlowAction = { type: "guess"; digits: number[] };

const solved = (s: HitBlowState) => s.guesses.some((g) => g.hit === DIGITS);
/** 周の終わり（全員が同じ回数だけ予想した） */
const lapDone = (s: HitBlowState) => s.guesses.length % s.players === 0;
export const isOver = (s: HitBlowState) => lapDone(s) && (solved(s) || s.guesses.length >= MAX_LAPS * s.players);
export const winnersOf = (s: HitBlowState) => [...new Set(s.guesses.filter((g) => g.hit === DIGITS).map((g) => g.seat))];

const validDigits = (d: unknown): d is number[] =>
  Array.isArray(d) && d.length === DIGITS && d.every((x) => Number.isInteger(x) && x >= 0 && x <= 9) && new Set(d).size === DIGITS;

/** これまでの結果と食い違わない数（答えの候補）の一覧 */
export function candidates(s: HitBlowState): number[][] {
  const out: number[][] = [];
  for (let a = 0; a < 10; a++)
    for (let b = 0; b < 10; b++)
      for (let c = 0; c < 10; c++) {
        if (a === b || b === c || a === c) continue;
        const x = [a, b, c];
        if (s.guesses.every((g) => { const j = judge(x, g.guess); return j.hit === g.hit && j.blow === g.blow; })) out.push(x);
      }
  return out;
}

export const rules = defineRules<HitBlowState, HitBlowAction, Record<string, never>>({
  id: "hitblow",
  name: "ヒット＆ブロー",
  category: "classic",
  description: "かくれた3けたの数を、全員で交互に予想する。ほかの人の結果もヒントにして、先に当てた人の勝ち",
  howToPlay: [
    `0〜9 の数字を${DIGITS}つ並べた数がかくれています（同じ数字はありません）。答えは1つで、全員同じです。`,
    `自分の番に数字を${DIGITS}つ選んで「これ！」を押します。ヒットは数字も場所も合っている数、ブローは数字は合っているけど場所が違う数です。`,
    "ほかの人の予想と結果も全部見えます。ヒントにして、先に当てた人の勝ちです。",
    `誰かが当てても、その周の最後の人までは予想できます（同じ周で当てた人はみんな勝ち）。${MAX_LAPS}周で誰も当てなければ引き分け。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => ({ ...partyBase(players, names), seed, turn: 0, guesses: [] }),
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "guess" || !validDigits(a.digits)) return { ok: false, reason: `違う数字を${DIGITS}つ選んでください` };
    const digits = [...a.digits];
    const guess: Guess = { seat: player, guess: digits, ...judge(answerOf(s.seed), digits) };
    return { ok: true, state: { ...s, guesses: [...s.guesses, guess], turn: nextSeat(s, s.turn) } };
  }),
  view: hideSeed,
  getResult: (s) => {
    if (!isOver(s)) return null;
    const win = winnersOf(s);
    const details = [`答えは ${answerOf(s.seed).join("")}`, `${s.guesses.length / s.players}周目`];
    if (win.length === 0) return { winner: null, reason: `${MAX_LAPS}周で誰も当てられなかった`, details };
    if (win.length === s.players) return { winner: null, reason: "全員が同じ周で当てた", details };
    if (win.length === 1) return { winner: win[0], reason: `${labelOf(s.names, win[0])}が当てた`, details };
    return { winner: null, winners: win, reason: "同じ周で当てた", details };
  },
  // CPU：これまでの結果と食い違わない数から選ぶ（弱いほど、ときどき適当に選ぶ）
  cpuAction: (s, _p, seed, level) => {
    const rand = seededRandom(seed);
    const list = candidates(s);
    if (list.length > 0 && rand() < [0.6, 0.85, 1][level]) return { type: "guess", digits: pick(list, rand) };
    return { type: "guess", digits: shuffled([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rand).slice(0, DIGITS) };
  },
});

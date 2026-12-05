import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/** ぴったり21：カードをひいて、合計を21にちかづける。21をこえたらアウト。いちばん21にちかい人に1点 */
export const RANKS = 10;
export const ROUNDS = 5;
export const card = (id: number) => cardOf(id, RANKS);

export interface TwentyOneState extends PartyBase {
  seed: number;
  round: number;
  deck: number[];
  hands: number[][];
  /** もうひかない人 */
  done: boolean[];
  turn: number;
  scores: number[];
  /** 前のラウンドの結果 */
  prev: { hands: number[][]; winners: number[] } | null;
}
export type TwentyOneAction = { type: "hit" } | { type: "stand" };

/** 合計（1は、21をこえないなら11として数える） */
export function totalOf(hand: number[]): number {
  let t = hand.reduce((a, id) => a + card(id).rank, 0);
  if (hand.some((id) => card(id).rank === 1) && t + 10 <= 21) t += 10;
  return t;
}

function deal(s: Omit<TwentyOneState, "deck" | "hands" | "done" | "turn">, round: number, start: number): Pick<TwentyOneState, "deck" | "hands" | "done" | "turn"> {
  const deck = shuffledIds(RANKS * 4, seededRandom(mixSeed(s.seed, round)));
  const hands = Array.from({ length: s.players }, () => deck.splice(-2, 2));
  return { deck, hands, done: Array(s.players).fill(false), turn: start };
}

/** 次のひく人（みんなおわったら -1） */
function nextOpen(done: boolean[], from: number): number {
  for (let k = 1; k <= done.length; k++) {
    const q = (from + k) % done.length;
    if (!done[q]) return q;
  }
  return -1;
}

function finishRound(s: TwentyOneState, done: boolean[], hands: number[][], deck: number[]): TwentyOneState {
  const ok = hands.map(totalOf).map((t) => (t <= 21 ? t : -1));
  const best = Math.max(...ok);
  const winners = best < 0 ? [] : ok.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);
  const scores = s.scores.map((x, i) => (winners.includes(i) ? x + 1 : x));
  const round = s.round + 1;
  const prev = { hands, winners };
  if (round >= ROUNDS) return { ...s, round, scores, prev, hands, done, deck, turn: -1 };
  return { ...s, round, scores, prev, ...deal(s, round, round % s.players) };
}

export const rules = defineRules<TwentyOneState, TwentyOneAction, Record<string, never>>({
  id: "twentyone",
  name: "ぴったり21",
  category: "cards",
  description: "カードをひいて、合計を21にちかづける。21をこえたらアウト。いちばん21にちかい人が1点（2〜4人。足りない席は CPU）",
  howToPlay: [
    `カードは 1〜${RANKS}。はじめに2枚ずつ配ります。1は、21をこえないときは11として数えます。`,
    "自分の番に「ひく」で1枚ひくか、「とめる」でおわりにします。合計が21をこえたらアウト（そこでおわり）。",
    "みんながとめたら、21をこえていない人の中で、いちばん21にちかい人に1点（同じならみんなに）。",
    `${ROUNDS}回やって、点の多い人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const s = { ...base, seed, round: 0, scores: Array(base.players).fill(0), prev: null };
    return { ...s, ...deal(s, 0, 0) };
  },
  applyAction: (s, a, player) => {
    if (s.round >= ROUNDS) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    const hands = s.hands.map((h) => [...h]);
    const deck = [...s.deck];
    const done = [...s.done];
    if (a?.type === "hit") {
      hands[player].push(deck.pop()!);
      if (totalOf(hands[player]) >= 21 || deck.length === 0) done[player] = true;
    } else if (a?.type === "stand") done[player] = true;
    else return { ok: false, reason: "その操作はできません" };
    const turn = done[player] ? nextOpen(done, player) : player;
    if (turn < 0) return { ok: true, state: finishRound(s, done, hands, deck) };
    return { ok: true, state: { ...s, hands, deck, done, turn } };
  },
  getTurn: (s) => (s.round >= ROUNDS ? -1 : s.turn),
  getResult: (s) => (s.round >= ROUNDS ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", `${ROUNDS}回の合計`) : null),
  // CPU：16以下ならひく
  cpuAction: (s, p) => (totalOf(s.hands[p]) <= 16 ? { type: "hit" } : { type: "stand" }),
});

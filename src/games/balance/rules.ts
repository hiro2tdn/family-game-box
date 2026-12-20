import { randInt } from "../../platform/kit/cpu";
import { hideSeed } from "../../platform/kit/hide";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * てんびん：1つのてんびんに、順番におもりを置く。おもりの重さは順に決まっていて（1〜4）、今のと次のが見える。
 * 置く場所は真ん中から左右に1〜5の目盛り（1つの目盛りに2個まで）。左右それぞれ「重さ×目盛り」の合計の差が LIMIT をこえると傾きすぎて倒れる。
 * 倒した人に「倒し」が1つ。てんびんを替えて、次の人から。全部のてんびんが終わって、倒しが少ない人の勝ち
 */
export const SPOTS = 5;
export const CAP = 2;
export const LIMIT = 10;
export const MAX_WEIGHT = 4;
/** 目盛り（左が負） */
export const PEGS = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5];

export interface BalanceState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  turn: number;
  /** 今のてんびん（0 から） */
  round: number;
  /** 目盛りごとに置いたおもり（PEGS の順） */
  load: number[][];
  /** このてんびんで置いた数 */
  placed: number;
  /** 今と次に置くおもりの重さ（この先の重さは入れない） */
  weights: [number, number];
  /** 席ごとの倒した回数 */
  falls: number[];
  /** 直前のできごと（倒れたら、倒れたてんびんも） */
  last: { seat: number; peg: number; weight: number; fell: boolean; load: number[][] } | null;
}
export type BalanceAction = { type: "place"; peg: number };

/** てんびんの数：始める人が全員同じ回数になるように（2人は4台） */
export const roundCount = (players: number) => (players === 2 ? 4 : players);
export const isOver = (s: BalanceState) => s.round >= roundCount(s.players);
/** てんびん r の n 個目のおもりの重さ（seed で決まる） */
export const weightOf = (seed: number, r: number, n: number) => randInt(seededRandom(mixSeed(seed, r * 1000 + n)), 1, MAX_WEIGHT);
/** 右に傾ける力（右が正） */
export const torqueOf = (load: readonly number[][]) => load.reduce((a, ws, i) => a + PEGS[i] * ws.reduce((x, y) => x + y, 0), 0);
const empty = () => PEGS.map(() => [] as number[]);
/** 今と次のおもりの重さ */
const weightsOf = (seed: number, r: number, n: number): [number, number] => [weightOf(seed, r, n), weightOf(seed, r, n + 1)];

/** 次のてんびんへ（次の人から） */
function nextRound(s: BalanceState, fell: number | null, last: BalanceState["last"]): BalanceState {
  const round = s.round + 1;
  return {
    ...s,
    round,
    load: empty(),
    placed: 0,
    weights: weightsOf(s.seed, round, 0),
    turn: round % s.players,
    falls: s.falls.map((n, i) => (i === fell ? n + 1 : n)),
    last,
  };
}

export const rules = defineRules<BalanceState, BalanceAction, Record<string, never>>({
  id: "balance",
  name: "てんびん",
  category: "action",
  description: "1つのてんびんに順番におもりを置く。次の人が困る場所を残すのが作戦。傾けすぎて倒した人の負け",
  howToPlay: [
    "1つのてんびんに、順番におもりを置きます。置くおもりの重さ（1〜4）は決まっていて、今のと次のが見えます。",
    `置く場所は、真ん中から左右に1〜5の目盛り（1つの目盛りに${CAP}個まで）。外側に置くほど強く傾きます（重さ×目盛り）。`,
    `左右の差が${LIMIT}をこえると、てんびんが倒れます。倒した人に「倒し」が1つ。てんびんを替えて、次の人から始めます。`,
    "次の人のおもりが置ける場所を残さないのが作戦。全部のてんびんが終わって、倒しが少ない人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, turn: 0, round: 0, load: empty(), placed: 0, weights: weightsOf(seed, 0, 0), falls: Array(base.players).fill(0), last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    const i = a?.type === "place" ? PEGS.indexOf(a.peg) : -1;
    if (i < 0) return { ok: false, reason: "その場所には置けません" };
    if (s.load[i].length >= CAP) return { ok: false, reason: "その目盛りはいっぱいです" };
    const weight = s.weights[0];
    const load = s.load.map((ws, k) => (k === i ? [...ws, weight] : ws));
    if (Math.abs(torqueOf(load)) > LIMIT) return { ok: true, state: nextRound(s, player, { seat: player, peg: a.peg, weight, fell: true, load }) };
    const next: BalanceState = { ...s, load, placed: s.placed + 1, weights: weightsOf(s.seed, s.round, s.placed + 1), turn: nextSeat(s, s.turn), last: { seat: player, peg: a.peg, weight, fell: false, load: [] } };
    // 全部の目盛りがいっぱい：誰も倒さずに次のてんびんへ
    if (load.every((ws) => ws.length >= CAP)) return { ok: true, state: nextRound(next, null, next.last) };
    return { ok: true, state: next };
  }),
  view: (s) => hideSeed(s),
  getResult: (s) => (isOver(s) ? rankResult(s.falls, (i) => labelOf(s.names, i), "回", "倒した回数が少ない", true) : null),
  // CPU：倒れない場所のうち、次の人が置ける場所が少なくなるところ（弱いほど適当）
  cpuAction: (s, _p, seed, level) => {
    const rand = seededRandom(seed);
    const [w, w2] = s.weights;
    const free = PEGS.filter((_, i) => s.load[i].length < CAP);
    const t = torqueOf(s.load);
    const safe = free.filter((p) => Math.abs(t + w * p) <= LIMIT);
    if (safe.length === 0) return { type: "place", peg: free[Math.floor(rand() * free.length)] };
    if (rand() > [0.4, 0.75, 1][level]) return { type: "place", peg: safe[Math.floor(rand() * safe.length)] };
    let best = safe[0];
    let bestV = Infinity;
    for (const p of safe) {
      const t2 = t + w * p;
      const left = free.filter((q) => q !== p || s.load[PEGS.indexOf(q)].length + 1 < CAP).filter((q) => Math.abs(t2 + w2 * q) <= LIMIT).length;
      const v = left + rand() * 0.5;
      if (v < bestV) [best, bestV] = [p, v];
    }
    return { type: "place", peg: best };
  },
});

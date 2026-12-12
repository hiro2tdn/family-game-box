import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { dieRoll, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * サイコロくずし：自分の盤（縦3列、1列に3個まで）に、ふったサイコロを置いていく。
 * 置いた列と同じ列に、次の人の同じ目があれば、それを全部くずす。同じ列に同じ目が並ぶと点が大きくなる
 */
export const COLS = 3;
export const DEPTH = 3;
/** 長くなりすぎないよう、1人この回数置いたらおわり */
export const MAX_TURNS = 20;

export interface KuzushiState extends PartyBase {
  /** 席ごと・列ごとのサイコロの目（置いた順） */
  boards: number[][][];
  turn: number;
  /** 振った回数（次の目は dieRoll(seed, rolls)） */
  rolls: number;
  seed: number;
  /** 終わった周の数（全員が1回ずつ置くと1周） */
  rounds: number;
  /** だれかの盤がうまった（すぐ終わり） */
  filled: boolean;
  over: boolean;
  last: { seat: number; col: number; value: number; broken: number[] } | null;
}
export type KuzushiAction = { type: "put"; col: number };

/** 今の番の人がふった目 */
export const dieOf = (s: KuzushiState) => dieRoll(s.seed, s.rolls);

/** 1列の点：同じ目が k 個なら、その目 × k × k（1個なら目のまま、2個なら4倍、3個なら9倍） */
export function colScore(col: readonly number[]): number {
  let sum = 0;
  for (let v = 1; v <= 6; v++) {
    const k = col.filter((x) => x === v).length;
    sum += v * k * k;
  }
  return sum;
}
export const scoreOf = (board: readonly number[][]) => board.reduce((a, c) => a + colScore(c), 0);

export const isOver = (s: KuzushiState) => s.over;

export const rules = defineRules<KuzushiState, KuzushiAction, Record<string, never>>({
  id: "kuzushi",
  name: "サイコロくずし",
  category: "dice",
  description: "ふったサイコロを自分の盤に置く。同じ列にある次の人の同じ目は、くずしてなくせる。点の一番多い人の勝ち",
  howToPlay: [
    `自分の盤は縦${COLS}列。1列に${DEPTH}個までサイコロを置けます。`,
    "自分の番にはサイコロが1個ふられます。空きのある列を選んで置きます。",
    "置いた列と同じ列に、次の人（自分のあとの番の人）の同じ目があれば、全部くずれてなくなります。",
    "列の点は目の合計。ただし同じ列に同じ目が2個なら4倍、3個なら9倍になります。",
    `だれかの盤が全部うまったら、すぐに終わり（1人${MAX_TURNS}回でも終わり）。点の一番多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return {
      ...base,
      boards: Array.from({ length: base.players }, () => Array.from({ length: COLS }, () => [])),
      turn: 0,
      rolls: 0,
      seed,
      rounds: 0,
      filled: false,
      over: false,
      last: null,
    };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "put" || !Number.isInteger(a.col) || a.col < 0 || a.col >= COLS) return { ok: false, reason: "列を選んでね" };
    if (s.boards[player][a.col].length >= DEPTH) return { ok: false, reason: "その列はいっぱいです" };
    const value = dieOf(s);
    const broken: number[] = [];
    const boards = s.boards.map((b, p) =>
      b.map((col, c) => {
        if (c !== a.col) return col;
        if (p === player) return [...col, value];
        if (p !== nextSeat(s, player)) return col;
        const hit = col.filter((x) => x === value).length;
        if (hit) broken.push(p);
        return col.filter((x) => x !== value);
      }),
    );
    const filled = s.filled || boards[player].every((c) => c.length >= DEPTH);
    const next = nextSeat(s, player);
    const rounds = next === 0 ? s.rounds + 1 : s.rounds;
    const over = filled || (next === 0 && rounds >= MAX_TURNS);
    return { ok: true, state: { ...s, boards, turn: next, rolls: s.rolls + 1, rounds, filled, over, last: { seat: player, col: a.col, value, broken } } };
  }),
  getResult: (s) =>
    s.over ? rankResult(s.boards.map(scoreOf), (i) => labelOf(s.names, i), "点", s.filled ? "盤がうまりました" : "決まった回数になりました") : null,
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const v = dieOf(s);
    const open = Array.from({ length: COLS }, (_, c) => c).filter((c) => s.boards[p][c].length < DEPTH);
    // 自分の点の増え方 ＋ くずせる次の人の点（少し軽く見る）
    return {
      type: "put",
      col: pickBest(
        open,
        (c) => {
          const mine = colScore([...s.boards[p][c], v]) - colScore(s.boards[p][c]);
          const b = s.boards[nextSeat(s, p)];
          const hurt = colScore(b[c]) - colScore(b[c].filter((x) => x !== v));
          return mine + hurt * 0.8 + rand() * 2;
        },
        rand,
      ),
    };
  },
});

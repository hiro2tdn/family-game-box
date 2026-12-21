import { DUO_HOWTO, duoBase, duoRules, type DuoBase } from "../../platform/kit/duo";
import { pickBest } from "../../platform/kit/cpu";
import { neighborsOf, rcOf } from "../../platform/kit/grid";
import { labelOf } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * いい子わるい子（2人）：6×6 の盤に、見た目が同じ「いい子」4つと「わるい子」4つずつ。どれがどれかは自分にしか見えない。
 * 番が来たら自分のコマを縦か横に1マス動かす。相手のコマのマスに入ると取れる（取ったら正体がわかる）。
 * 勝ち：相手のいい子を4つ全部取る／自分のわるい子を4つ全部取らせる／自分のいい子を相手側の奥の角から外へ出す
 */
export const SIZE = 6;
export const G = { cols: SIZE, rows: SIZE };
export const EACH = 4;
/** これだけ動いても決着しなければ、取ったいい子の数で決める */
export const MAX_MOVES = 200;

export interface Piece {
  seat: number;
  good: boolean;
}
export interface GoodBadState extends DuoBase {
  board: (Piece | null)[];
  turn: number;
  moves: number;
  /** 席ごとに、取った相手のコマ（正体つき） */
  taken: Piece[][];
  winner: number | null;
  over: boolean;
  reason: string;
  last: { seat: number; from: number; to: number; took: Piece | null } | null;
}
/** to = -1 は角から外へ出る */
export type GoodBadAction = { type: "move"; from: number; to: number };

/** その席のコマが出られる角（相手側の奥の2つの角） */
export const exitsOf = (seat: number) => (seat === 0 ? [0, SIZE - 1] : [SIZE * SIZE - SIZE, SIZE * SIZE - 1]);
/** 最初に並べるマス（自分側の奥2列の真ん中4列） */
export const startCellsOf = (seat: number) => {
  const rows = seat === 0 ? [SIZE - 2, SIZE - 1] : [1, 0];
  return rows.flatMap((r) => [1, 2, 3, 4].map((c) => r * SIZE + c));
};

export const takenGood = (s: GoodBadState, seat: number) => s.taken[seat].filter((p) => p.good).length;
export const takenBad = (s: GoodBadState, seat: number) => s.taken[seat].filter((p) => !p.good).length;

export function stepsFrom(s: GoodBadState, from: number): number[] {
  const p = s.board[from];
  if (!p) return [];
  const out = neighborsOf(G, from).filter((to) => s.board[to]?.seat !== p.seat);
  if (p.good && exitsOf(p.seat).includes(from)) out.push(-1);
  return out;
}
export const movesOf = (s: GoodBadState, seat: number): GoodBadAction[] =>
  s.board.flatMap((p, from) => (p?.seat === seat ? stepsFrom(s, from).map((to) => ({ type: "move" as const, from, to })) : []));

function finish(s: GoodBadState, winner: number | null, reason: string): GoodBadState {
  return { ...s, over: true, winner, reason, turn: -1 };
}

export function play(s: GoodBadState, a: GoodBadAction): GoodBadState {
  const seat = s.turn;
  const p = s.board[a.from]!;
  const board = [...s.board];
  board[a.from] = null;
  const base = { ...s, moves: s.moves + 1 };
  if (a.to === -1) return finish({ ...base, board, last: { seat, from: a.from, to: -1, took: null } }, seat, "いい子が外へ出た");
  const took = board[a.to];
  board[a.to] = p;
  const taken = s.taken.map((t, i) => (i === seat && took ? [...t, took] : t));
  const next: GoodBadState = { ...base, board, taken, turn: 1 - seat, last: { seat, from: a.from, to: a.to, took } };
  if (takenGood(next, seat) >= EACH) return finish(next, seat, "相手のいい子を全部取った");
  if (takenBad(next, seat) >= EACH) return finish(next, 1 - seat, "わるい子を全部取らせた");
  if (next.moves >= MAX_MOVES) {
    const [a0, a1] = [takenGood(next, 0), takenGood(next, 1)];
    return finish(next, a0 === a1 ? null : a0 > a1 ? 0 : 1, "決着がつかないので、取ったいい子の数");
  }
  return next;
}

export const rules = defineRules<GoodBadState, GoodBadAction, Record<string, never>>({
  id: "goodbad",
  name: "いい子わるい子",
  ...duoRules(),
  category: "board",
  description: "見た目が同じいい子とわるい子。相手のいい子を取るか、自分のいい子を外へ逃がせば勝ち",
  howToPlay: [
    `6×6 の盤に、いい子${EACH}つとわるい子${EACH}つずつ。見た目は同じで、どれがどれかは自分にしか見えません（並びは最初にランダムで決まります）。`,
    "番が来たら、自分のコマを縦か横に1マス動かします。相手のコマのマスに入ると、そのコマを取れます（取ると正体がわかります）。",
    "相手のいい子を全部取ったら勝ち。でも、相手のわるい子を全部取ってしまったら負け。",
    "自分のいい子が相手側の奥の角（緑色のマス）にいるとき、次の番に「いい子を外へ出す」を押して外へ出したら勝ち。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, _players, names) => {
    const board: (Piece | null)[] = Array(SIZE * SIZE).fill(null);
    for (const seat of [0, 1]) {
      const kinds = shuffled([true, true, true, true, false, false, false, false], seededRandom(mixSeed(seed, 10 + seat)));
      startCellsOf(seat).forEach((c, k) => (board[c] = { seat, good: kinds[k] }));
    }
    return { ...duoBase(names), board, turn: 0, moves: 0, taken: [[], []], winner: null, over: false, reason: "", last: null };
  },
  ...turnRules((s) => s.over, (s, a, player) => {
    if (a?.type !== "move" || !Number.isInteger(a.from) || !Number.isInteger(a.to) || s.board[a.from]?.seat !== player || !stepsFrom(s, a.from).includes(a.to))
      return { ok: false, reason: "そこへは動けません" };
    return { ok: true, state: play(s, a) };
  }),
  getResult: (s) => {
    if (!s.over) return null;
    const details = [0, 1].map((p) => `${labelOf(s.names, p)}　いい子${takenGood(s, p)}・わるい子${takenBad(s, p)}を取った`);
    return { winner: s.winner, reason: s.reason, details };
  },
  // CPU：相手のコマの正体は見ない（残りの数から見こむ）。出られるなら出る、角を守る、いい子は角へ、わるい子は相手のそばへ
  cpuAction: (s, me, seed, level = 1) => {
    const rand = seededRandom(seed);
    const them = 1 - me;
    const leftGood = EACH - takenGood(s, me);
    const leftBad = EACH - takenBad(s, me);
    const pGood = leftGood / Math.max(1, leftGood + leftBad);
    const dist = (i: number, cells: number[]) => Math.min(...cells.map((c) => Math.abs(rcOf(G, i).r - rcOf(G, c).r) + Math.abs(rcOf(G, i).c - rcOf(G, c).c)));
    const nearEnemy = (i: number, board: (Piece | null)[]) => neighborsOf(G, i).some((n) => board[n]?.seat === them);
    const noise = [10, 3, 0.6][level] ?? 3;
    return pickBest(
      movesOf(s, me),
      (m) => {
        if (m.to === -1) return 1e6;
        const p = s.board[m.from]!;
        let v = 0;
        const target = s.board[m.to];
        if (target) {
          // 相手が自分の出口の角にいたら、取って止める
          if (exitsOf(them).includes(m.to)) v += 60;
          v += pGood * 12 - (1 - pGood) * 9;
          if (leftBad <= 1) v -= (1 - pGood) * 80;
          if (leftGood <= 1) v += pGood * 80;
        }
        if (p.good) {
          v += (dist(m.from, exitsOf(me)) - dist(m.to, exitsOf(me))) * 2.5;
          if (nearEnemy(m.to, s.board)) v -= level >= 1 ? 5 : 0;
        } else {
          v += nearEnemy(m.to, s.board) ? 2 : 0;
          v += (dist(m.from, exitsOf(them)) - dist(m.to, exitsOf(them))) * 0.8;
        }
        return v + rand() * noise;
      },
      rand,
    );
  },
});

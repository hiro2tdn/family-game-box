import { DUO_HOWTO, duoBase, duoRules, other, searchBest, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * ならべてとる（ナイン・メンズ・モリス）：線でつながった24の点に、こまを9こずつおいていく。
 * 線の上に自分のこまを3つならべたら、相手のこまを1つ取れる。おき終わったら、となりの点へ動かす。
 * 相手のこまを2こにするか、動けなくした人の勝ち
 */
export const HAND = 9;
export const MAX_MOVES = 200;
/** 点の場所（7×7 のどこか。[行, 列]） */
export const POINTS: [number, number][] = [
  [0, 0], [0, 3], [0, 6], [1, 1], [1, 3], [1, 5], [2, 2], [2, 3], [2, 4],
  [3, 0], [3, 1], [3, 2], [3, 4], [3, 5], [3, 6],
  [4, 2], [4, 3], [4, 4], [5, 1], [5, 3], [5, 5], [6, 0], [6, 3], [6, 6],
];
export const MILLS = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23],
  [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23],
];
/** となりの点（ならびの中でとなりあう点） */
export const ADJ: number[][] = POINTS.map((_, i) => {
  const set = new Set<number>();
  for (const m of MILLS) {
    const k = m.indexOf(i);
    if (k < 0) continue;
    if (k > 0) set.add(m[k - 1]);
    if (k < 2) set.add(m[k + 1]);
  }
  return [...set];
});

export interface MillState extends DuoBase {
  /** 点ごとのこま（席。なければ -1） */
  board: number[];
  hand: number[];
  turn: number;
  /** ならべたので、相手のこまを取るところ */
  removing: boolean;
  moves: number;
  last: { from: number | null; to: number | null; removed: number | null } | null;
  winner: number | null;
}
export type MillAction = { type: "place"; to: number } | { type: "move"; from: number; to: number } | { type: "remove"; at: number };

export const onBoard = (s: MillState, seat: number) => s.board.filter((p) => p === seat).length;
const total = (s: MillState, seat: number) => onBoard(s, seat) + s.hand[seat];
const inMill = (board: number[], i: number) => MILLS.some((m) => m.includes(i) && m.every((j) => board[j] === board[i]));
/** こまが3こだけになったら、どこへでもとべる */
export const canFly = (s: MillState, seat: number) => s.hand[seat] === 0 && onBoard(s, seat) === 3;

/** 取れる相手のこま（ならびの中のこまは、ほかに取れるこまがないときだけ） */
export function removable(s: MillState, seat: number): number[] {
  const foe = s.board.flatMap((p, i) => (p === other(seat) ? [i] : []));
  const free = foe.filter((i) => !inMill(s.board, i));
  return free.length ? free : foe;
}

export function movesOf(s: MillState, seat: number): MillAction[] {
  if (s.removing) return removable(s, seat).map((at) => ({ type: "remove", at }));
  const empty = s.board.flatMap((p, i) => (p < 0 ? [i] : []));
  if (s.hand[seat] > 0) return empty.map((to) => ({ type: "place", to }));
  const list: MillAction[] = [];
  const fly = canFly(s, seat);
  s.board.forEach((p, from) => {
    if (p !== seat) return;
    for (const to of fly ? empty : ADJ[from].filter((j) => s.board[j] < 0)) list.push({ type: "move", from, to });
  });
  return list;
}

function finish(s: MillState, seat: number): MillState {
  const next = { ...s, turn: other(seat), removing: false };
  const foe = other(seat);
  let winner: number | null = null;
  if (total(next, foe) < 3 || movesOf(next, foe).length === 0) winner = seat;
  else if (next.moves >= MAX_MOVES) {
    const d = total(next, 0) - total(next, 1);
    winner = d === 0 ? -1 : d > 0 ? 0 : 1;
  }
  return { ...next, winner };
}

function play(s: MillState, a: MillAction, seat: number): MillState {
  const board = [...s.board];
  if (a.type === "remove") {
    board[a.at] = -1;
    return finish({ ...s, board, moves: s.moves + 1, last: { from: s.last?.from ?? null, to: s.last?.to ?? null, removed: a.at } }, seat);
  }
  const hand = [...s.hand];
  if (a.type === "place") hand[seat]--;
  else board[a.from] = -1;
  board[a.to] = seat;
  const next: MillState = { ...s, board, hand, moves: s.moves + 1, last: { from: a.type === "move" ? a.from : null, to: a.to, removed: null } };
  return inMill(board, a.to) ? { ...next, removing: true } : finish(next, seat);
}

function evaluate(s: MillState, me: number): number {
  if (s.winner === me) return 10000 - s.moves;
  if (s.winner === other(me)) return -10000 + s.moves;
  if (s.winner === -1) return 0;
  let v = (total(s, me) - total(s, other(me))) * 100;
  if (s.removing) v += s.turn === me ? 90 : -90;
  // あと1つでならぶ線
  for (const m of MILLS) {
    const mine = m.filter((i) => s.board[i] === me).length;
    const theirs = m.filter((i) => s.board[i] === other(me)).length;
    if (mine === 2 && theirs === 0) v += 12;
    if (theirs === 2 && mine === 0) v -= 12;
  }
  return v;
}

export const rules = defineRules<MillState, MillAction, Record<string, never>>({
  id: "mill",
  name: "ならべてとる",
  ...duoRules(),
  description: "こまを点において、線の上に3つならべたら相手のこまを1つ取る。相手のこまを2こにした人の勝ち（2人で対戦。ひとりなら CPU と）",
  howToPlay: [
    `はじめは手もちのこま${HAND}こを、1こずつ空いている点におきます。`,
    "線の上に自分のこまを3つならべたら、相手のこまを1つ取れます（3つならんでいるこまは、ほかに取れるこまがないときだけ取れます）。",
    "手もちがなくなったら、自分のこまを線でつながったとなりの点へ動かします。こまが3こになったら、どの点へもとべます。",
    `相手のこまを2こにするか、動けなくした人の勝ち。${MAX_MOVES}手で決まらなければ、こまの多い人の勝ちです。`,
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({
    ...duoBase(names),
    board: Array(POINTS.length).fill(-1),
    hand: [HAND, HAND],
    turn: 0,
    removing: false,
    moves: 0,
    last: null,
    winner: null,
  }),
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (!a || !["place", "move", "remove"].includes(a.type)) return { ok: false, reason: "その操作はできません" };
    const ms = movesOf(s, player);
    const same = (m: MillAction) =>
      m.type === a.type && (m.type === "remove" ? m.at === (a as typeof m).at : m.type === "place" ? m.to === (a as typeof m).to : m.from === (a as typeof m).from && m.to === (a as typeof m).to);
    const m = ms.find(same);
    if (!m) return { ok: false, reason: s.removing ? "取る相手のこまをえらんでね" : "そこにはおけません" };
    return { ok: true, state: play(s, m, player) };
  },
  getTurn: (s) => (s.winner !== null ? -1 : s.turn),
  getResult: (s) =>
    s.winner === null
      ? null
      : s.winner === -1
        ? { winner: null, reason: `${MAX_MOVES}手で、こまの数が同じ` }
        : {
            winner: s.winner,
            reason: s.moves >= MAX_MOVES ? "のこったこまが多い" : total(s, other(s.winner)) < 3 ? `${labelOf(s.names, s.winner)}が相手のこまを2こにした` : "相手が動けなくなった",
          },
  cpuAction: (s, p, seed) =>
    searchBest(s, p, {
      moves: (st) => movesOf(st, st.turn),
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: 3,
      rand: seededRandom(seed),
    }),
});

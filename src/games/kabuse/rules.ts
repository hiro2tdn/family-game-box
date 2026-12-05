import { DUO_HOWTO, duoBase, duoRules, other, searchBest, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * かぶせて三目：大・中・小のこまで遊ぶ三目ならべ。小さいこまには、大きいこまをかぶせられる。
 * 盤のこまを動かしてもよい（下のこまが出てくる）。自分の色のこま（いちばん上）が3つならんだら勝ち
 */
export const SIZES = 3;
export const EACH = 2;
/** これだけ動いても決まらなければ引き分け */
export const MAX_MOVES = 60;
export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export type Piece = { seat: number; size: number };
export interface KabuseState extends DuoBase {
  /** マスごとのこまの山（下から上） */
  cells: Piece[][];
  /** 手もち（hand[席][大きさ] = のこりの数） */
  hand: number[][];
  turn: number;
  moves: number;
  last: { to: number; from: number | null } | null;
  /** 勝った席（まだなら null、引き分けは -1） */
  winner: number | null;
}
export type KabuseAction = { type: "put"; size: number; to: number } | { type: "move"; from: number; to: number };

export const top = (s: KabuseState, i: number): Piece | undefined => s.cells[i][s.cells[i].length - 1];
const fits = (s: KabuseState, size: number, to: number) => (top(s, to)?.size ?? -1) < size;

export function lineOf(s: KabuseState, seat: number): number[] | null {
  return LINES.find((l) => l.every((i) => top(s, i)?.seat === seat)) ?? null;
}

export function movesOf(s: KabuseState, seat: number): KabuseAction[] {
  const list: KabuseAction[] = [];
  for (let size = 0; size < SIZES; size++) {
    if (s.hand[seat][size] <= 0) continue;
    for (let to = 0; to < 9; to++) if (fits(s, size, to)) list.push({ type: "put", size, to });
  }
  for (let from = 0; from < 9; from++) {
    const p = top(s, from);
    if (p?.seat !== seat) continue;
    for (let to = 0; to < 9; to++) if (to !== from && fits(s, p.size, to)) list.push({ type: "move", from, to });
  }
  return list;
}

function play(s: KabuseState, a: KabuseAction, seat: number): KabuseState {
  const cells = s.cells.map((c) => [...c]);
  const hand = s.hand.map((h) => [...h]);
  let piece: Piece;
  if (a.type === "put") {
    hand[seat][a.size]--;
    piece = { seat, size: a.size };
  } else piece = cells[a.from].pop()!;
  cells[a.to].push(piece);
  const next: KabuseState = { ...s, cells, hand, turn: other(seat), moves: s.moves + 1, last: { to: a.to, from: a.type === "move" ? a.from : null } };
  // 自分のならびが先。こまを動かして相手のならびが出てきたら相手の勝ち
  const winner = lineOf(next, seat) ? seat : lineOf(next, other(seat)) ? other(seat) : next.moves >= MAX_MOVES || movesOf(next, other(seat)).length === 0 ? -1 : null;
  return { ...next, winner };
}

function evaluate(s: KabuseState, me: number): number {
  if (s.winner === me) return 1000 - s.moves;
  if (s.winner === other(me)) return -1000 + s.moves;
  if (s.winner === -1) return 0;
  let v = 0;
  for (const l of LINES) {
    const mine = l.filter((i) => top(s, i)?.seat === me).length;
    const theirs = l.filter((i) => top(s, i)?.seat === other(me)).length;
    if (theirs === 0) v += mine * mine;
    if (mine === 0) v -= theirs * theirs;
  }
  // 大きいこまを手もちにのこしておくと強い
  v += s.hand[me][2] * 2 - s.hand[other(me)][2] * 2;
  return v;
}

export const rules = defineRules<KabuseState, KabuseAction, Record<string, never>>({
  id: "kabuse",
  name: "かぶせて三目",
  ...duoRules(),
  description: "大・中・小のこまの三目ならべ。小さいこまには大きいこまをかぶせて、ひっくり返せる（2人で対戦。ひとりなら CPU と）",
  howToPlay: [
    "こまは大・中・小が2こずつ。自分の番に、手もちのこまを盤におくか、盤の上の自分のこまを動かします。",
    "どのこまも、自分より小さいこま（相手のでも自分のでも）の上にかぶせられます。",
    "いちばん上が自分の色のこまで、たて・よこ・ななめに3つならべたら勝ち。",
    "こまを動かすと、下にかくれていたこまが出てきます。相手のならびが出てきたら、相手の勝ちになるので気をつけて。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({
    ...duoBase(names),
    cells: Array.from({ length: 9 }, () => []),
    hand: [Array(SIZES).fill(EACH), Array(SIZES).fill(EACH)],
    turn: 0,
    moves: 0,
    last: null,
    winner: null,
  }),
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (!a || (a.type !== "put" && a.type !== "move")) return { ok: false, reason: "その操作はできません" };
    const ok = movesOf(s, player).some((m) => JSON.stringify(m) === JSON.stringify(a.type === "put" ? { type: "put", size: a.size, to: a.to } : { type: "move", from: a.from, to: a.to }));
    if (!ok) return { ok: false, reason: "そこにはおけません" };
    return { ok: true, state: play(s, a, player) };
  },
  getTurn: (s) => (s.winner !== null ? -1 : s.turn),
  getResult: (s) =>
    s.winner === null
      ? null
      : s.winner === -1
        ? { winner: null, reason: s.moves >= MAX_MOVES ? `${MAX_MOVES}手で決まらなかった` : "動かせるこまがない" }
        : { winner: s.winner, reason: `${labelOf(s.names, s.winner)}が3つならべた` },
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

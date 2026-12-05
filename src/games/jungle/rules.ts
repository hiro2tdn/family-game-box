import { DUO_HOWTO, duoBase, duoRules, other, searchBest, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * どうぶつ大将（闘獣棋）：7×9の盤。どうぶつには強さ（1〜8）があり、同じか弱い相手を取れる。
 * いちばん弱いねずみだけが、いちばん強いぞうを取れる。川に入れるのはねずみだけ。ライオンととらは川をとびこえる。
 * 相手のすあなに入った人の勝ち
 */
export const COLS = 7;
export const ROWS = 9;
export const MAX_MOVES = 200;
export const ANIMALS = ["", "ねずみ", "ねこ", "いぬ", "おおかみ", "ひょう", "とら", "ライオン", "ぞう"];
const RAT = 1;
const TIGER = 6;
const LION = 7;
const ELEPHANT = 8;

export type Piece = { seat: number; rank: number } | null;
export interface JungleState extends DuoBase {
  board: Piece[];
  turn: number;
  moves: number;
  last: { from: number; to: number; took: number } | null;
  winner: number | null;
}
export type JungleAction = { type: "move"; from: number; to: number };

const rc = (i: number) => [Math.floor(i / COLS), i % COLS] as const;
const at = (r: number, c: number) => r * COLS + c;
const inside = (r: number, c: number) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
export const isWater = (i: number) => {
  const [r, c] = rc(i);
  return r >= 3 && r <= 5 && (c === 1 || c === 2 || c === 4 || c === 5);
};
/** 席のすあな（席0 は下、席1 は上） */
export const denOf = (seat: number) => (seat === 0 ? at(8, 3) : at(0, 3));
export const trapsOf = (seat: number) => (seat === 0 ? [at(8, 2), at(8, 4), at(7, 3)] : [at(0, 2), at(0, 4), at(1, 3)]);

function canTake(s: JungleState, from: number, to: number): boolean {
  const a = s.board[from]!;
  const b = s.board[to];
  if (!b) return true;
  if (b.seat === a.seat) return false;
  // 川の中と外では取り合えない
  if (isWater(from) !== isWater(to)) return false;
  // 自分のわなにいる相手は、だれでも取れる
  if (trapsOf(a.seat).includes(to)) return true;
  if (a.rank === RAT && b.rank === ELEPHANT) return true;
  if (a.rank === ELEPHANT && b.rank === RAT) return false;
  return a.rank >= b.rank;
}

export function stepsFrom(s: JungleState, from: number): number[] {
  const p = s.board[from];
  if (!p) return [];
  const [r, c] = rc(from);
  const out: number[] = [];
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let rr = r + dr;
    let cc = c + dc;
    if (!inside(rr, cc)) continue;
    let to = at(rr, cc);
    if (isWater(to)) {
      if (p.rank === LION || p.rank === TIGER) {
        // 川をとびこえる（川の中にねずみがいたらとべない）
        let blocked = false;
        while (inside(rr, cc) && isWater(at(rr, cc))) {
          if (s.board[at(rr, cc)]) blocked = true;
          rr += dr;
          cc += dc;
        }
        if (blocked || !inside(rr, cc)) continue;
        to = at(rr, cc);
      } else if (p.rank !== RAT) continue;
    }
    if (to === denOf(p.seat)) continue;
    if (canTake(s, from, to)) out.push(to);
  }
  return out;
}

export function movesOf(s: JungleState, seat: number): JungleAction[] {
  const list: JungleAction[] = [];
  s.board.forEach((p, from) => {
    if (p?.seat === seat) for (const to of stepsFrom(s, from)) list.push({ type: "move", from, to });
  });
  return list;
}

function play(s: JungleState, a: JungleAction, seat: number): JungleState {
  const board = [...s.board];
  const took = board[a.to]?.rank ?? 0;
  board[a.to] = board[a.from];
  board[a.from] = null;
  const next: JungleState = { ...s, board, turn: other(seat), moves: s.moves + 1, last: { from: a.from, to: a.to, took } };
  let winner: number | null = null;
  if (a.to === denOf(other(seat))) winner = seat;
  else if (!board.some((p, i) => p?.seat === other(seat) && stepsFrom(next, i).length > 0)) winner = seat;
  else if (next.moves >= MAX_MOVES) {
    const d = power(next, 0) - power(next, 1);
    winner = d === 0 ? -1 : d > 0 ? 0 : 1;
  }
  return { ...next, winner };
}

const VALUE = [0, 5, 2, 3, 4, 5, 7, 8, 9];
const power = (s: JungleState, seat: number) => s.board.reduce((n, p) => n + (p?.seat === seat ? VALUE[p.rank] : 0), 0);

function evaluate(s: JungleState, me: number): number {
  if (s.winner === me) return 10000 - s.moves;
  if (s.winner === other(me)) return -10000 + s.moves;
  if (s.winner === -1) return 0;
  let v = (power(s, me) - power(s, other(me))) * 40;
  s.board.forEach((p, i) => {
    if (!p) return;
    const [r, c] = rc(i);
    const [dr, dc] = rc(denOf(other(p.seat)));
    const near = 12 - (Math.abs(r - dr) + Math.abs(c - dc));
    v += (p.seat === me ? 1 : -1) * near;
  });
  return v;
}

const START: [number, number, number][] = [
  [0, 0, LION], [0, 6, TIGER], [1, 1, 3], [1, 5, 2], [2, 0, RAT], [2, 2, 5], [2, 4, 4], [2, 6, ELEPHANT],
];

export const rules = defineRules<JungleState, JungleAction, Record<string, never>>({
  id: "jungle",
  name: "どうぶつ大将",
  ...duoRules(),
  description: "強さのちがう8ひきのどうぶつで、相手のすあなをめざす。ねずみはぞうに勝てる！ 川やわなもある（2人で対戦。ひとりなら CPU と）",
  howToPlay: [
    "どうぶつは、たて・よこに1マスずつ進みます。数字が強さ（ねずみ1・ねこ2・いぬ3・おおかみ4・ひょう5・とら6・ライオン7・ぞう8）。",
    "相手のどうぶつのマスに進むと取れます。取れるのは、自分と同じか弱い相手だけ。でも、ねずみはぞうを取れます（ぞうはねずみを取れません）。",
    "青い川に入れるのはねずみだけ。ライオンととらは、川をまっすぐとびこえられます（川の中にねずみがいるとき以外）。",
    "相手のすあなのまわりの「わな」に入ったどうぶつは、どの強さの相手にも取られます。",
    `相手のすあな（★）に入った人の勝ち。自分のすあなには入れません。${MAX_MOVES}手で決まらなければ、のこったどうぶつの強い人の勝ちです。`,
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => {
    const board: Piece[] = Array(COLS * ROWS).fill(null);
    for (const [r, c, rank] of START) {
      board[at(r, c)] = { seat: 1, rank };
      board[at(ROWS - 1 - r, COLS - 1 - c)] = { seat: 0, rank };
    }
    return { ...duoBase(names), board, turn: 0, moves: 0, last: null, winner: null };
  },
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "move" || s.board[a.from]?.seat !== player || !stepsFrom(s, a.from).includes(a.to)) return { ok: false, reason: "そこには動けません" };
    return { ok: true, state: play(s, { type: "move", from: a.from, to: a.to }, player) };
  },
  getTurn: (s) => (s.winner !== null ? -1 : s.turn),
  getResult: (s) =>
    s.winner === null
      ? null
      : s.winner === -1
        ? { winner: null, reason: `${MAX_MOVES}手で決まらなかった` }
        : {
            winner: s.winner,
            reason: s.last?.to === denOf(other(s.winner)) ? `${labelOf(s.names, s.winner)}が相手のすあなに入った` : s.moves >= MAX_MOVES ? "のこったどうぶつが強い" : "相手が動けなくなった",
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

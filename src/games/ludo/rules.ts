import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { dieRoll, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { hideSeed } from "../../platform/kit/hide";

/**
 * ルドー：サイコロを振って、自分の駒を盤のまわり（52マス）を1周させ、自分のゴールの列へ入れる。
 * 6が出たら駒を出せる・もう1回振れる。相手の駒のマスに止まったら、その駒をふり出しに戻す（安全なマスでは戻せない）。
 * 自分の駒を全部ゴールに入れた人の勝ち
 */
export const PIECES = 4;
export const TRACK = 52;
/** 1周（0〜50）のあと、ゴールの列 51〜55、56 でゴール */
export const GOAL = 56;
/** 席の始まりの角（2人なら向かい合わせ） */
export const cornerOf = (players: number, seat: number) => (players === 2 ? seat * 2 : seat);
/** 盤の上のマス（駒の進んだ数 → 盤の 0〜51） */
export const cellOf = (players: number, seat: number, pos: number) => (cornerOf(players, seat) * 13 + pos) % TRACK;
/** 安全なマス（スタートと★） */
export const SAFE = new Set([0, 13, 26, 39, 8, 21, 34, 47]);

export interface LudoState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 席ごとの駒の進んだ数（-1 はふり出し、GOAL はゴール） */
  pieces: number[][];
  turn: number;
  /** 振った目（まだ振っていなければ null） */
  die: number | null;
  rolls: number;
  over: boolean;
  last: { seat: number; die: number; piece: number | null; captured: number[]; again: boolean } | null;
}
export type LudoAction = { type: "roll" } | { type: "move"; piece: number };

export function movesOf(s: LudoState, seat: number, die: number): number[] {
  return s.pieces[seat].flatMap((pos, k) => ((pos < 0 ? die === 6 : pos + die <= GOAL && pos < GOAL) ? [k] : []));
}
/** 動かしたあとの進んだ数 */
const target = (pos: number, die: number) => (pos < 0 ? 0 : pos + die);
/** その駒を動かすとつかまる相手の席 */
export function capturesOf(s: LudoState, seat: number, piece: number, die: number): number[] {
  const to = target(s.pieces[seat][piece], die);
  if (to > 50) return [];
  const cell = cellOf(s.players, seat, to);
  if (SAFE.has(cell)) return [];
  return s.pieces.flatMap((ps, p) => (p !== seat && ps.some((x) => x >= 0 && x <= 50 && cellOf(s.players, p, x) === cell) ? [p] : []));
}
const isOver = (s: LudoState) => s.over;
const doneOf = (ps: readonly number[]) => ps.every((x) => x === GOAL);

/** 番を終える（6なら同じ人がもう1回） */
function endTurn(s: LudoState, seat: number, die: number): LudoState {
  return { ...s, die: null, turn: die === 6 ? seat : nextSeat(s, seat) };
}

export const rules = defineRules<LudoState, LudoAction, Record<string, never>>({
  id: "ludo",
  name: "ルドー",
  category: "world",
  description: "サイコロで駒を進めて盤を1周し、ゴールへ。相手の駒に止まるとふり出しに戻せる",
  howToPlay: [
    `駒は${PIECES}つずつ。はじめはみんなふり出しにいます。`,
    "自分の番にサイコロを振ります。6が出たら、ふり出しの駒を自分のスタートのマスに出せます。",
    "出ている駒は、出た目の数だけ進みます。盤を1周したら自分の色の列に入り、ちょうどの目で真ん中のゴールへ。",
    "相手の駒がいるマスに止まったら、その駒はふり出しに戻ります（スタートと★のマスは安全で、戻せません）。",
    "6が出たら、もう1回振れます。自分の駒を全部ゴールに入れた人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, pieces: Array.from({ length: base.players }, () => Array(PIECES).fill(-1)), turn: 0, die: null, rolls: 0, over: false, last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type === "roll") {
      if (s.die !== null) return { ok: false, reason: "動かす駒を選んでね" };
      const die = dieRoll(s.seed, s.rolls);
      const rolled = { ...s, die, rolls: s.rolls + 1 };
      // 動かせる駒がなければ、そのまま番を終える
      if (!movesOf(s, player, die).length) return { ok: true, state: { ...endTurn(rolled, player, die), last: { seat: player, die, piece: null, captured: [], again: die === 6 } } };
      return { ok: true, state: rolled };
    }
    if (a?.type !== "move" || s.die === null || !movesOf(s, player, s.die).includes(a.piece)) return { ok: false, reason: "その駒は動かせません" };
    const die = s.die;
    const captured = capturesOf(s, player, a.piece, die);
    const to = target(s.pieces[player][a.piece], die);
    const cell = cellOf(s.players, player, to);
    const pieces = s.pieces.map((ps, p) =>
      p === player ? ps.map((x, k) => (k === a.piece ? to : x)) : captured.includes(p) ? ps.map((x) => (x >= 0 && x <= 50 && cellOf(s.players, p, x) === cell ? -1 : x)) : ps,
    );
    const over = doneOf(pieces[player]);
    const moved = { ...s, pieces, over };
    const last = { seat: player, die, piece: a.piece, captured, again: die === 6 && !over };
    return { ok: true, state: over ? { ...moved, die: null, last } : { ...endTurn(moved, player, die), last } };
  }),
  view: hideSeed,
  getResult: (s) =>
    s.over ? rankResult(s.pieces.map((ps) => ps.reduce((a, x) => a + Math.max(0, x + 1), 0)), (i) => labelOf(s.names, i), "歩", "駒を全部ゴールに入れました") : null,
  // CPU：つかまえる手 → ゴールに入る手 → 駒を出す手 → 一番後ろの駒を進める
  cpuAction: (s, p, seed) => {
    if (s.die === null) return { type: "roll" };
    const rand = seededRandom(seed);
    const die = s.die;
    const piece = pickBest(
      movesOf(s, p, die),
      (k) => {
        const pos = s.pieces[p][k];
        const to = target(pos, die);
        return capturesOf(s, p, k, die).length * 100 + (to === GOAL ? 60 : 0) + (pos < 0 ? 40 : 0) + (to > 50 ? 20 : 0) - pos * 0.2 + rand();
      },
      rand,
    );
    return { type: "move", piece };
  },
});

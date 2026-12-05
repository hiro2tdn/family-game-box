import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { diceRoll, mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/** ふたしめ：1〜9のふたを、サイコロの合計になるようにしめていく。のこったふたの数の合計が少ない人の勝ち */
export const TILES = 9;
export const ROUNDS = 2;
export interface ShutState extends PartyBase {
  seed: number;
  /** 今の番の人の、あいているふた */
  open: number[];
  /** ふった目（番のおわりでは、さいごにふった目） */
  dice: number[];
  /** 次にすること：ふる・しめる */
  phase: "roll" | "shut";
  turn: number;
  /** 何回めの番か（全員で ROUNDS 回ずつ） */
  turns: number;
  rolls: number;
  scores: number[];
  last: { seat: number; left: number } | null;
}
export type ShutAction = { type: "roll" } | { type: "shut"; tiles: number[] };

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const isOver = (s: ShutState) => s.turns >= s.players * ROUNDS;

/** open の中から合計が target になる組み合わせ（ぜんぶ） */
export function combos(open: number[], target: number): number[][] {
  const out: number[][] = [];
  const walk = (i: number, left: number, cur: number[]) => {
    if (left === 0) {
      out.push(cur);
      return;
    }
    for (let k = i; k < open.length; k++) if (open[k] <= left) walk(k + 1, left - open[k], [...cur, open[k]]);
  };
  walk(0, target, []);
  return out;
}
/** 1つでふるか（のこりの合計が6以下なら1つ） */
export const diceCount = (open: number[]) => (sum(open) <= 6 ? 1 : 2);

function endTurn(s: ShutState, open: number[], dice: number[]): ShutState {
  const left = sum(open);
  return {
    ...s,
    dice,
    phase: "roll",
    scores: s.scores.map((x, i) => (i === s.turn ? x + left : x)),
    open: Array.from({ length: TILES }, (_, i) => i + 1),
    turn: nextSeat(s, s.turn),
    turns: s.turns + 1,
    last: { seat: s.turn, left },
  };
}

export const rules = defineRules<ShutState, ShutAction, Record<string, never>>({
  id: "shutbox",
  name: "ふたしめ",
  category: "dice",
  description: "サイコロをふって、出た目の合計になるように1〜9のふたをしめていく。のこったふたの合計が少ない人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番に、サイコロを2つふります（のこりのふたの合計が6以下なら1つ）。",
    "出た目の合計と同じになるように、あいているふたをえらんでしめます（例：8 なら 8、または 5 と 3 など）。",
    "しめたら、またふります。しめられる組み合わせがなくなったら番はおわり。のこったふたの数の合計が点になります。",
    `みんな${ROUNDS}回ずつ番をして、点の合計が少ない人の勝ち。ぜんぶしめたら0点です。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, open: Array.from({ length: TILES }, (_, i) => i + 1), dice: [], phase: "roll", turn: 0, turns: 0, rolls: 0, scores: Array(base.players).fill(0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type === "roll") {
      if (s.phase !== "roll") return { ok: false, reason: "先にふたをしめてね" };
      const dice = diceRoll(mixSeed(s.seed, s.rolls), diceCount(s.open));
      const next: ShutState = { ...s, dice, phase: "shut", rolls: s.rolls + 1, last: null };
      return { ok: true, state: combos(s.open, sum(dice)).length ? next : endTurn(next, s.open, dice) };
    }
    if (a?.type === "shut") {
      if (s.phase !== "shut") return { ok: false, reason: "先にサイコロをふってね" };
      if (!Array.isArray(a.tiles) || new Set(a.tiles).size !== a.tiles.length || !a.tiles.every((t) => s.open.includes(t)) || sum(a.tiles) !== sum(s.dice)) {
        return { ok: false, reason: "目の合計と同じになるようにえらんでね" };
      }
      const open = s.open.filter((t) => !a.tiles.includes(t));
      if (open.length === 0) return { ok: true, state: endTurn(s, open, s.dice) };
      return { ok: true, state: { ...s, open, phase: "roll" } };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "のこったふたの合計", true) : null),
  // CPU：大きい数のふたから、少ない枚数でしめる
  cpuAction: (s, _p, seed) => {
    if (s.phase === "roll") return { type: "roll" };
    const options = combos(s.open, sum(s.dice));
    return { type: "shut", tiles: pickBest(options, (c) => Math.max(...c) * 10 - c.length, seededRandom(seed)) };
  },
});

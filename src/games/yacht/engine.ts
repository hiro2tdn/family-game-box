import { dieRoll } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import type { ApplyResult, GameResult } from "../../platform/types";

import { SEAT_NAMES } from "../../platform/kit/party";
export { SEAT_NAMES };
export const DICE = 5;
export const ROLLS = 3;
/** 上の6つ（1〜6の目）の合計がこれ以上ならボーナス */
export const BONUS_AT = 63;
export const BONUS = 35;

/** 役（点をつける欄） */
export const CATEGORIES = [
  { name: "1の目", note: "1の目の合計" },
  { name: "2の目", note: "2の目の合計" },
  { name: "3の目", note: "3の目の合計" },
  { name: "4の目", note: "4の目の合計" },
  { name: "5の目", note: "5の目の合計" },
  { name: "6の目", note: "6の目の合計" },
  { name: "チョイス", note: "全部の目の合計" },
  { name: "4つ同じ", note: "4つ以上同じ目なら、全部の目の合計" },
  { name: "3つと2つ", note: "3つ同じ目と2つ同じ目なら、全部の目の合計" },
  { name: "4つ並び", note: "1-2-3-4 などの4つ続きなら15点" },
  { name: "5つ並び", note: "1-2-3-4-5 か 2-3-4-5-6 なら30点" },
  { name: "5つ同じ", note: "5つとも同じ目なら50点" },
] as const;
export const UPPER = 6;

/** サイコロを振る（hold[i] が true のサイコロはそのまま） / 役を選んで点をつける */
export type YachtAction = { type: "roll"; hold?: boolean[] } | { type: "score"; cat: number };

export interface YachtState {
  players: number;
  names: string[];
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** これまでに振ったサイコロの数（目はシードとこの数から決まる） */
  rolls: number;
  /** 今のサイコロ（まだふっていなければ 0） */
  dice: number[];
  /** この番であと何回ふれるか */
  left: number;
  /** sheet[席][役] の点（まだなら null） */
  sheet: (number | null)[][];
  turn: number;
  last: { player: number; kind: "roll"; rolled: number[] } | { player: number; kind: "score"; cat: number; points: number } | null;
}

export function createInitialState(seed: number, players: number, names: string[]): YachtState {
  const n = Math.max(2, Math.min(4, players));
  return {
    players: n,
    names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
    seed,
    rolls: 0,
    dice: Array(DICE).fill(0),
    left: ROLLS,
    sheet: Array.from({ length: n }, () => Array(CATEGORIES.length).fill(null)),
    turn: 0,
    last: null,
  };
}

/** サイコロの目で、その役に何点つくか */
export function scoreFor(dice: number[], cat: number): number {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) counts[d]++;
  const sum = dice.reduce((a, b) => a + b, 0);
  const max = Math.max(...counts);
  const run = (len: number) => {
    let best = 0;
    let cur = 0;
    for (let v = 1; v <= 6; v++) {
      cur = counts[v] > 0 ? cur + 1 : 0;
      best = Math.max(best, cur);
    }
    return best >= len;
  };
  if (cat < UPPER) return counts[cat + 1] * (cat + 1);
  switch (cat) {
    case 6:
      return sum;
    case 7:
      return max >= 4 ? sum : 0;
    case 8:
      return max === 5 || (counts.includes(3) && counts.includes(2)) ? sum : 0;
    case 9:
      return run(4) ? 15 : 0;
    case 10:
      return run(5) ? 30 : 0;
    case 11:
      return max === 5 ? 50 : 0;
  }
  return 0;
}

export function upperSum(row: (number | null)[]): number {
  return row.slice(0, UPPER).reduce<number>((a, b) => a + (b ?? 0), 0);
}
export function totalOf(row: (number | null)[]): number {
  const all = row.reduce<number>((a, b) => a + (b ?? 0), 0);
  return all + (upperSum(row) >= BONUS_AT ? BONUS : 0);
}

export const isOver = (s: YachtState) => s.sheet.every((row) => row.every((x) => x !== null));

export function applyAction(s: YachtState, action: YachtAction, player: number): ApplyResult<YachtState> {
  if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
  if (player !== s.turn) return { ok: false, reason: "まだ番ではありません" };
  if (action?.type === "roll") {
    if (s.left <= 0) return { ok: false, reason: "もうふれません。役を選んでください" };
    // 最初の1回は、全部ふる
    const hold = s.left === ROLLS ? [] : Array.isArray(action.hold) ? action.hold : [];
    let rolls = s.rolls;
    const rolled: number[] = [];
    const dice = s.dice.map((d, i) => {
      if (hold[i] === true) return d;
      rolled.push(i);
      return dieRoll(s.seed, rolls++);
    });
    if (rolled.length === 0) return { ok: false, reason: "振るサイコロがありません" };
    return { ok: true, state: { ...s, dice, rolls, left: s.left - 1, last: { player, kind: "roll", rolled } } };
  }
  if (action?.type === "score") {
    const cat = action.cat;
    if (s.left === ROLLS) return { ok: false, reason: "先にサイコロを振ってください" };
    if (!Number.isInteger(cat) || cat < 0 || cat >= CATEGORIES.length || s.sheet[player][cat] !== null) {
      return { ok: false, reason: "そこには点をつけられません" };
    }
    const points = scoreFor(s.dice, cat);
    const sheet = s.sheet.map((row, p) => (p === player ? row.map((x, k) => (k === cat ? points : x)) : row));
    return {
      ok: true,
      state: { ...s, sheet, dice: Array(DICE).fill(0), left: ROLLS, turn: (player + 1) % s.players, last: { player, kind: "score", cat, points } },
    };
  }
  return { ok: false, reason: "その操作はできません" };
}

export const getTurn = (s: YachtState) => (isOver(s) ? -1 : s.turn);

export function getResult(s: YachtState): GameResult | null {
  if (!isOver(s)) return null;
  return rankResult(s.sheet.map(totalOf), (i) => s.names[i] || SEAT_NAMES[i], "点", "合計点");
}

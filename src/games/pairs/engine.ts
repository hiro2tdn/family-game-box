import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import type { ApplyResult, GameResult } from "../../platform/types";

import { SEAT_NAMES } from "../../platform/kit/party";
export { SEAT_NAMES };

/** 絵の種類の数（art.ts の FACES と同じ数） */
export const FACE_COUNT = 12;

export type PairsSize = "small" | "medium" | "large";
export interface PairsOptions {
  size: PairsSize;
}
/** カードの並び（どれも縦長）。cols×rows 枚＝その半分の組 */
export const GRIDS: Record<PairsSize, { cols: number; rows: number }> = {
  small: { cols: 3, rows: 4 },
  medium: { cols: 4, rows: 5 },
  large: { cols: 4, rows: 6 },
};
export const SIZES = Object.keys(GRIDS) as PairsSize[];

/** カードを1枚めくる（pos は左上から 0, 1, 2…） */
export type PairsAction = { type: "flip"; pos: number };

export interface PairsState {
  cols: number;
  rows: number;
  players: number;
  names: string[];
  /** カードごとの絵の番号 */
  cards: number[];
  /** カードごとの、取った席（まだなら -1） */
  owner: number[];
  /** 今めくれているカード（0〜2枚。2枚なら、そろわなかった前の番の2枚。次にめくるときに伏せる） */
  open: number[];
  /** 一度でもめくられたカード（CPU が覚えるのに使う） */
  seen: boolean[];
  turn: number;
  /** 直前にめくった2枚と、そろったか */
  last: { a: number; b: number; player: number; match: boolean } | null;
}

export function createInitialState(options: PairsOptions, seed: number, players: number, names: string[]): PairsState {
  const { cols, rows } = GRIDS[SIZES.includes(options?.size) ? options.size : "medium"];
  const n = Math.max(2, Math.min(4, players));
  const pairs = (cols * rows) / 2;
  const rand = seededRandom(seed);
  // 使う絵もシードで選ぶ（毎回ちがう絵がまざる）
  const faces = shuffled(Array.from({ length: FACE_COUNT }, (_, i) => i), rand).slice(0, pairs);
  const cards = shuffled([...faces, ...faces], rand);
  return {
    cols,
    rows,
    players: n,
    names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
    cards,
    owner: Array(cards.length).fill(-1),
    open: [],
    seen: Array(cards.length).fill(false),
    turn: 0,
    last: null,
  };
}

/** 今めくれるカードか */
export function canFlip(s: PairsState, pos: number): boolean {
  if (!Number.isInteger(pos) || pos < 0 || pos >= s.cards.length || s.owner[pos] >= 0) return false;
  return !(s.open.length === 1 && s.open[0] === pos);
}

export const isOver = (s: PairsState) => s.owner.every((o) => o >= 0);

export function applyAction(s: PairsState, action: PairsAction, player: number): ApplyResult<PairsState> {
  if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
  if (player !== s.turn) return { ok: false, reason: "まだあなたの番ではありません" };
  const pos = action?.type === "flip" ? action.pos : -1;
  if (!canFlip(s, pos)) return { ok: false, reason: "そのカードはめくれません" };
  // 前の番のそろわなかった2枚は、ここで伏せる
  const open = [...(s.open.length === 2 ? [] : s.open), pos];
  const seen = [...s.seen];
  seen[pos] = true;
  if (open.length < 2) return { ok: true, state: { ...s, open, seen } };
  const [a, b] = open;
  const match = s.cards[a] === s.cards[b];
  const owner = [...s.owner];
  if (match) owner[a] = owner[b] = player;
  return {
    ok: true,
    state: {
      ...s,
      owner,
      seen,
      // そろったら取って、もう一度同じ人。そろわなければ2枚はめくれたまま次の人へ
      open: match ? [] : open,
      turn: match ? player : (player + 1) % s.players,
      last: { a, b, player, match },
    },
  };
}

export const getTurn = (s: PairsState) => (isOver(s) ? -1 : s.turn);

/** 席ごとの取った組の数 */
export function scoresOf(s: PairsState): number[] {
  const n = Array(s.players).fill(0);
  for (const o of s.owner) if (o >= 0) n[o]++;
  return n.map((x) => x / 2);
}

export function getResult(s: PairsState): GameResult | null {
  if (!isOver(s)) return null;
  return rankResult(scoresOf(s), (i) => s.names[i] || SEAT_NAMES[i], "組", `取った組の数（全部で${s.cards.length / 2}組）`);
}

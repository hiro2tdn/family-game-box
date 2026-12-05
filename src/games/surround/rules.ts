import { pickBest } from "../../platform/kit/cpu";
import { floodFrom, neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * かこみどり：順番に石を置き、ほかの人の石のまわりの空きをぜんぶふさぐと、その石を取れる。
 * おわりに、盤の自分の石＋取った石の多い人の勝ち
 */
export const G = { cols: 7, rows: 7 };
/** 1人この回数置いたらおわり */
export const MOVES = 14;

export interface SurroundState extends PartyBase {
  cells: number[];
  turn: number;
  moves: number;
  passes: number;
  captured: number[];
  last: { seat: number; at: number; took: number[] } | null;
}
export type SurroundAction = { type: "place"; at: number } | { type: "pass" };

/** つながった同じ石と、その空き（息） */
export function groupOf(cells: number[], at: number) {
  const p = cells[at];
  const stones = floodFrom(G, at, (i) => cells[i] === p);
  const libs = new Set(stones.flatMap((i) => neighborsOf(G, i)).filter((i) => cells[i] < 0));
  return { stones, libs: libs.size };
}

/** at に置いたあと（置けなければ null）：取った石も返す */
export function placeAt(cells: number[], at: number, p: number): { cells: number[]; took: number[] } | null {
  if (cells[at] >= 0) return null;
  const next = [...cells];
  next[at] = p;
  const took: number[] = [];
  for (const n of neighborsOf(G, at)) {
    if (next[n] >= 0 && next[n] !== p) {
      const g = groupOf(next, n);
      if (g.libs === 0)
        for (const i of g.stones) {
          took.push(i);
          next[i] = -1;
        }
    }
  }
  // 自分から取られる形（息がない）には置けない
  if (groupOf(next, at).libs === 0) return null;
  return { cells: next, took };
}

export const isOver = (s: SurroundState) => s.moves >= MOVES * s.players || s.passes >= s.players || s.cells.every((c) => c >= 0);
export const pointsOf = (s: SurroundState) => Array.from({ length: s.players }, (_, p) => s.cells.filter((c) => c === p).length + s.captured[p]);

export const rules = defineRules<SurroundState, SurroundAction, Record<string, never>>({
  id: "surround",
  name: "かこみどり",
  category: "board",
  description: "順番に石を置き、ほかの人の石のまわりをかこんで取る。盤の石と取った石の多い人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番に、空いているマスに石を1つ置きます（パスもできます）。",
    "たて・よこにつながった石のまわり（たて・よこ）の空きが、ほかの人の石で全部ふさがったら、その石は取られます。",
    "まわりの空きがなくなるところには、自分では置けません（ほかの人の石を取れるときはべつ）。",
    `1人${MOVES}回ずつ置くか、みんな続けてパスしたらおわり。盤にある自分の石＋取った石の多い人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, cells: Array(G.cols * G.rows).fill(-1), turn: 0, moves: 0, passes: 0, captured: Array(base.players).fill(0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type === "pass") return { ok: true, state: { ...s, turn: nextSeat(s, player), moves: s.moves + 1, passes: s.passes + 1, last: null } };
    if (a?.type !== "place" || !Number.isInteger(a.at) || a.at < 0 || a.at >= s.cells.length) return { ok: false, reason: "その操作はできません" };
    const r = placeAt(s.cells, a.at, player);
    if (!r) return { ok: false, reason: "そこには置けません" };
    return {
      ok: true,
      state: { ...s, cells: r.cells, turn: nextSeat(s, player), moves: s.moves + 1, passes: 0, captured: s.captured.map((x, i) => (i === player ? x + r.took.length : x)), last: { seat: player, at: a.at, took: r.took } },
    };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(pointsOf(s), (i) => labelOf(s.names, i), "こ", "盤の石＋取った石") : null),
  // CPU：取れる石が多い手。自分の石の息がふえる手。あぶない（息1）手はさける
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const opts = s.cells.map((c, i) => (c < 0 ? i : -1)).filter((i) => i >= 0 && placeAt(s.cells, i, p));
    if (!opts.length) return { type: "pass" };
    const at = pickBest(opts, (i) => {
      const r = placeAt(s.cells, i, p)!;
      const libs = groupOf(r.cells, i).libs;
      const pressure = neighborsOf(G, i).filter((n) => s.cells[n] >= 0 && s.cells[n] !== p && groupOf(s.cells, n).libs <= 2).length;
      return r.took.length * 10 + Math.min(libs, 4) + pressure * 2 - (libs === 1 ? 8 : 0) + rand();
    }, rand);
    return { type: "place", at };
  },
});

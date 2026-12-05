import { pickBest } from "../../platform/kit/cpu";
import { DIRS8, idxOf, inGrid, neighborsOf, rcOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * ぴょんぴょんおひっこし：すみの6このこまを、むかいのすみへ引っこしさせる。
 * となりへ1マス動くか、こまを1つとびこえて（何回でも続けて）進む。先に全部引っこした人の勝ち
 */
export const G = { cols: 8, rows: 8 };
export const PIECES = 6;
/** 1人この回数動いたらおわり（引っこしたこまの数で順位） */
export const MAX_MOVES = 45;

/** すみ（0：左下、1：右上、2：左上、3：右下）の6マス（3・2・1 の三角） */
export function campOf(corner: number): number[] {
  const out: number[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - r; c++) {
    const [rr, cc] = corner === 0 ? [G.rows - 1 - r, c] : corner === 1 ? [r, G.cols - 1 - c] : corner === 2 ? [r, c] : [G.rows - 1 - r, G.cols - 1 - c];
    out.push(idxOf(G, rr, cc));
  }
  return out;
}
/** 席の行き先（むかいのすみ） */
export const goalOf = (seat: number) => campOf([1, 0, 3, 2][seat]);
const goalCorner = (seat: number) => {
  const g = [1, 0, 3, 2][seat];
  return g === 0 ? { r: G.rows - 1, c: 0 } : g === 1 ? { r: 0, c: G.cols - 1 } : g === 2 ? { r: 0, c: 0 } : { r: G.rows - 1, c: G.cols - 1 };
};

export interface HalmaState extends PartyBase {
  cells: number[];
  turn: number;
  moves: number;
  last: { seat: number; from: number; to: number } | null;
  winner: number;
}
export type HalmaAction = { type: "move"; from: number; to: number };

/** from のこまが行けるマス（1マス、またはとびこえの続き） */
export function reachOf(cells: number[], from: number): number[] {
  const out = new Set<number>();
  for (const n of neighborsOf(G, from, DIRS8)) if (cells[n] < 0) out.add(n);
  const seen = new Set([from]);
  const stack = [from];
  while (stack.length) {
    const i = stack.pop()!;
    const { r, c } = rcOf(G, i);
    for (const [dr, dc] of DIRS8) {
      const [mr, mc, tr, tc] = [r + dr, c + dc, r + 2 * dr, c + 2 * dc];
      if (!inGrid(G, tr, tc)) continue;
      const mid = idxOf(G, mr, mc);
      const to = idxOf(G, tr, tc);
      if (cells[mid] >= 0 && cells[to] < 0 && !seen.has(to)) {
        seen.add(to);
        out.add(to);
        stack.push(to);
      }
    }
  }
  out.delete(from);
  return [...out];
}

export const homeCount = (s: HalmaState, p: number) => goalOf(p).filter((i) => s.cells[i] === p).length;
export const isOver = (s: HalmaState) => s.winner >= 0 || s.moves >= MAX_MOVES * s.players;
const dist = (seat: number, i: number) => {
  const g = goalCorner(seat);
  const { r, c } = rcOf(G, i);
  return Math.max(Math.abs(r - g.r), Math.abs(c - g.c));
};

export const rules = defineRules<HalmaState, HalmaAction, Record<string, never>>({
  id: "halma",
  name: "ぴょんぴょんおひっこし",
  category: "board",
  description: "すみの6このこまを、ぴょんぴょんとびこえて、むかいのすみへ引っこしさせる。先に全部引っこした人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "みんな盤のすみに6このこまを持っています。行き先は、むかいのすみ（うすく色がついたところ）です。",
    "自分の番に、こまを1つえらんで動かします。となりのマス（ななめも）へ1マス動くか、となりのこま（だれのでも）を1つとびこえて、その先の空きマスへ。とびこえは何回でも続けられます。",
    "行き先のすみに、こまを6こ全部入れた人の勝ち。",
    `1人${MAX_MOVES}回ずつ動かしてもおわらないときは、行き先に入ったこまの多い人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const cells = Array(G.cols * G.rows).fill(-1);
    for (let p = 0; p < base.players; p++) for (const i of campOf(p)) cells[i] = p;
    return { ...base, cells, turn: 0, moves: 0, last: null, winner: -1 };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "move" || s.cells[a.from] !== player || !reachOf(s.cells, a.from).includes(a.to)) return { ok: false, reason: "そこへは動けません" };
    const cells = [...s.cells];
    cells[a.to] = player;
    cells[a.from] = -1;
    const next = { ...s, cells, turn: nextSeat(s, player), moves: s.moves + 1, last: { seat: player, from: a.from, to: a.to } };
    return { ok: true, state: { ...next, winner: homeCount(next, player) === PIECES ? player : -1 } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          Array.from({ length: s.players }, (_, p) => homeCount(s, p)),
          (i) => labelOf(s.names, i),
          "こ",
          s.winner >= 0 ? `${labelOf(s.names, s.winner)}が全部引っこしました` : "引っこしたこまの数",
        )
      : null,
  // CPU：行き先に近づく分がいちばん大きい手（行き先に入ったこまはなるべく動かさない）
  cpuAction: (s, p, seed) => {
    const moves: HalmaAction[] = [];
    s.cells.forEach((c, from) => {
      if (c === p) for (const to of reachOf(s.cells, from)) moves.push({ type: "move", from, to });
    });
    const goal = new Set(goalOf(p));
    return pickBest(moves, (m) => dist(p, m.from) - dist(p, m.to) + (goal.has(m.to) && !goal.has(m.from) ? 1.5 : 0) - (goal.has(m.from) && !goal.has(m.to) ? 3 : 0), seededRandom(seed));
  },
});

import { pickBest } from "../../platform/kit/cpu";
import { DIRS4, idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * おしだしずもう：こまを1マス動かす。動く先にこまがあれば、ならんだこまをまとめておす。
 * 土俵の外におしだされたこまはおしまい。こまがのこっている最後の人の勝ち
 */
export const G = { cols: 6, rows: 6 };
export const PIECES = 2;
export const MAX_MOVES = 30;

export interface PushState extends PartyBase {
  cells: number[];
  turn: number;
  moves: number;
  /** おしだした数 */
  pushed: number[];
  last: { seat: number; from: number; dir: number; out: number[] } | null;
}
export type PushAction = { type: "push"; from: number; dir: number };

const START = [
  [idxOf(G, 4, 1), idxOf(G, 4, 2)],
  [idxOf(G, 1, 4), idxOf(G, 1, 3)],
  [idxOf(G, 1, 1), idxOf(G, 2, 1)],
  [idxOf(G, 4, 4), idxOf(G, 3, 4)],
];

export const piecesOf = (s: PushState, p: number) => s.cells.filter((c) => c === p).length;
const inPlay = (s: PushState) => Array.from({ length: s.players }, (_, p) => p).filter((p) => piecesOf(s, p) > 0);
export const isOver = (s: PushState) => inPlay(s).length <= 1 || s.moves >= MAX_MOVES * s.players;

/** from のこまを dir へ。おしたこまのならびをずらし、外に出たこまを返す */
export function pushFrom(cells: number[], from: number, dir: number): { cells: number[]; out: number[] } | null {
  const [dr, dc] = DIRS4[dir];
  const chain: number[] = [];
  let { r, c } = rcOf(G, from);
  while (inGrid(G, r, c) && cells[idxOf(G, r, c)] >= 0) {
    chain.push(idxOf(G, r, c));
    r += dr;
    c += dc;
  }
  // 自分ひとりで外へは出られない
  if (chain.length === 1 && !inGrid(G, r, c)) return null;
  const next = [...cells];
  const out: number[] = [];
  for (let k = chain.length - 1; k >= 0; k--) {
    const { r: rr, c: cc } = rcOf(G, chain[k]);
    const [tr, tc] = [rr + dr, cc + dc];
    if (inGrid(G, tr, tc)) next[idxOf(G, tr, tc)] = cells[chain[k]];
    else out.push(cells[chain[k]]);
    next[chain[k]] = -1;
  }
  return { cells: next, out };
}

export const rules = defineRules<PushState, PushAction, Record<string, never>>({
  id: "pushout",
  name: "おしだしずもう",
  category: "board",
  description: "こまを1マス動かし、ならんだこまをまとめておす。土俵の外におしだされたらおしまい。最後までのこった人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    `みんな土俵に${PIECES}このこまを持っています。自分の番に、自分のこまを1つえらび、たて・よこのどれかへ1マス動かします。`,
    "動く先にこまがあれば、そのむこうにならんだこまも、まとめて1マスおします（自分のこまもおされます）。",
    "土俵の外におしだされたこまはおしまい。自分のこまだけで外に出ることはできません。",
    `こまがのこっている最後の1人の勝ち。1人${MAX_MOVES}回ずつ動かしてもおわらないときは、のこったこまの多い人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const cells = Array(G.cols * G.rows).fill(-1);
    for (let p = 0; p < base.players; p++) for (const i of START[p]) cells[i] = p;
    const first = { ...base, cells, turn: 0, moves: 0, pushed: Array(base.players).fill(0), last: null };
    return first;
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "push" || s.cells[a.from] !== player || !(a.dir >= 0 && a.dir < 4)) return { ok: false, reason: "その操作はできません" };
    const r = pushFrom(s.cells, a.from, a.dir);
    if (!r) return { ok: false, reason: "そこへは動けません" };
    const others = r.out.filter((p) => p !== player).length;
    let next: PushState = { ...s, cells: r.cells, moves: s.moves + 1, pushed: s.pushed.map((x, i) => (i === player ? x + others : x)), last: { seat: player, from: a.from, dir: a.dir, out: r.out } };
    // こまのない人はとばす
    let turn = nextSeat(s, player);
    for (let k = 0; k < s.players && piecesOf(next, turn) === 0; k++) turn = nextSeat(s, turn);
    next = { ...next, turn };
    return { ok: true, state: next };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          Array.from({ length: s.players }, (_, p) => piecesOf(s, p) * 10 + s.pushed[p]),
          (i) => labelOf(s.names, i),
          "",
          inPlay(s).length === 1 ? `のこったのは ${labelOf(s.names, inPlay(s)[0])}` : "のこったこま（×10）＋おしだした数",
        )
      : null,
  // CPU：ほかの人のこまをおしだせる手。自分のこまがはしにいない手
  cpuAction: (s, p, seed) => {
    const moves: PushAction[] = [];
    s.cells.forEach((c, from) => {
      if (c === p) for (let dir = 0; dir < 4; dir++) if (pushFrom(s.cells, from, dir)) moves.push({ type: "push", from, dir });
    });
    const edge = (cells: number[]) =>
      cells.reduce((a, c, i) => {
        if (c !== p) return a;
        const { r, c: cc } = rcOf(G, i);
        return a + (r === 0 || r === G.rows - 1 || cc === 0 || cc === G.cols - 1 ? 1 : 0);
      }, 0);
    return pickBest(moves, (m) => {
      const r = pushFrom(s.cells, m.from, m.dir)!;
      return r.out.filter((x) => x !== p).length * 10 - r.out.filter((x) => x === p).length * 12 - edge(r.cells) * 2;
    }, seededRandom(seed));
  },
});

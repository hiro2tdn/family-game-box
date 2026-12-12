import { pickBest } from "../../platform/kit/cpu";
import { DIRS4, idxOf, rcOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * 押し出しずもう：コマを1マス動かす。動く先にコマがあれば、並んだこまをまとめておす。
 * 土俵の外に押し出されたコマはおしまい。コマが残っている最後の人の勝ち。
 * 土俵は SHRINK_ROUNDS 回ずつ動かすごとに外側1周がなくなり、6×6 → 4×4 → 2×2 と小さくなる
 */
export const G = { cols: 6, rows: 6 };
export const PIECES = 2;
/** 1人がこの回数ずつ動かすごとに、土俵が1周小さくなる */
export const SHRINK_ROUNDS = 4;
/** 1人がこの回数ずつ動かしたら終わり */
export const MAX_MOVES = 12;
const MAX_LAYER = 2;

export interface PushState extends PartyBase {
  cells: number[];
  turn: number;
  moves: number;
  /** 押し出した数 */
  pushed: number[];
  last: { seat: number; from: number; dir: number; out: number[]; fell: number[] } | null;
}
export type PushAction = { type: "push"; from: number; dir: number };

const START = [
  [idxOf(G, 4, 1), idxOf(G, 4, 2)],
  [idxOf(G, 1, 4), idxOf(G, 1, 3)],
  [idxOf(G, 1, 1), idxOf(G, 2, 1)],
  [idxOf(G, 4, 4), idxOf(G, 3, 4)],
];

/** moves 回動かしたあとの土俵の小ささ（0: 6×6, 1: 4×4, 2: 2×2） */
export const layerAt = (moves: number, players: number) => Math.min(MAX_LAYER, Math.floor(moves / (SHRINK_ROUNDS * players)));
export const layerOf = (s: PushState) => layerAt(s.moves, s.players);
/** 小さくなるまであと何回（自分の番の数）。もう小さくならなければ null */
export const roundsToShrink = (s: PushState) =>
  layerOf(s) >= MAX_LAYER ? null : SHRINK_ROUNDS - Math.floor(s.moves / s.players) % SHRINK_ROUNDS;
export const inRing = (layer: number, r: number, c: number) => r >= layer && r < G.rows - layer && c >= layer && c < G.cols - layer;

export const piecesOf = (s: PushState, p: number) => s.cells.filter((c) => c === p).length;
const inPlay = (s: PushState) => Array.from({ length: s.players }, (_, p) => p).filter((p) => piecesOf(s, p) > 0);
export const isOver = (s: PushState) => inPlay(s).length <= 1 || s.moves >= MAX_MOVES * s.players;

/** from のコマを dir へ。押したコマの並びをずらし、外に出たコマを返す */
export function pushFrom(cells: number[], from: number, dir: number, layer = 0): { cells: number[]; out: number[] } | null {
  const [dr, dc] = DIRS4[dir];
  const chain: number[] = [];
  let { r, c } = rcOf(G, from);
  const inGrid = (r: number, c: number) => inRing(layer, r, c);
  while (inGrid(r, c) && cells[idxOf(G, r, c)] >= 0) {
    chain.push(idxOf(G, r, c));
    r += dr;
    c += dc;
  }
  // 自分ひとりで外へは出られない
  if (chain.length === 1 && !inGrid(r, c)) return null;
  const next = [...cells];
  const out: number[] = [];
  for (let k = chain.length - 1; k >= 0; k--) {
    const { r: rr, c: cc } = rcOf(G, chain[k]);
    const [tr, tc] = [rr + dr, cc + dc];
    if (inGrid(tr, tc)) next[idxOf(G, tr, tc)] = cells[chain[k]];
    else out.push(cells[chain[k]]);
    next[chain[k]] = -1;
  }
  return { cells: next, out };
}

export const rules = defineRules<PushState, PushAction, Record<string, never>>({
  id: "pushout",
  name: "押し出しずもう",
  category: "board",
  description: "コマを1マス動かし、並んだこまをまとめておす。土俵の外に押し出されたらおしまい。土俵はだんだん小さくなる。最後まで残った人の勝ち",
  howToPlay: [
    `みんな土俵に${PIECES}個のコマを持っています。自分の番に、自分のコマを1つ選び、縦・横のどれかへ1マス動かします。`,
    "動く先にコマがあれば、そのむこうに並んだこまも、まとめて1マスおします（自分のコマも押されます）。",
    "土俵の外に押し出されたコマはおしまい。自分のこまだけで外に出ることはできません。",
    `1人${SHRINK_ROUNDS}回ずつ動かすごとに、土俵の外側1周がなくなります（6×6 → 4×4 → 2×2）。そこにいたコマも外へ落ちます。`,
    `コマが残っている最後の1人の勝ち。1人${MAX_MOVES}回ずつ動かしても終わらないときは、残ったコマの多い人の勝ちです。`,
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
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "push" || s.cells[a.from] !== player || !(a.dir >= 0 && a.dir < 4)) return { ok: false, reason: "その操作はできません" };
    const r = pushFrom(s.cells, a.from, a.dir, layerOf(s));
    if (!r) return { ok: false, reason: "そこへは動けません" };
    const others = r.out.filter((p) => p !== player).length;
    const moves = s.moves + 1;
    // 土俵が小さくなったら、外になったマスのコマは落ちる
    const layer = layerAt(moves, s.players);
    const fell: number[] = [];
    const cells = r.cells.map((p, i) => {
      const { r: rr, c } = rcOf(G, i);
      if (p >= 0 && !inRing(layer, rr, c)) {
        fell.push(p);
        return -1;
      }
      return p;
    });
    let next: PushState = { ...s, cells, moves, pushed: s.pushed.map((x, i) => (i === player ? x + others : x)), last: { seat: player, from: a.from, dir: a.dir, out: r.out, fell } };
    // コマのない人は飛ばす
    let turn = nextSeat(s, player);
    for (let k = 0; k < s.players && piecesOf(next, turn) === 0; k++) turn = nextSeat(s, turn);
    next = { ...next, turn };
    return { ok: true, state: next };
  }),
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          Array.from({ length: s.players }, (_, p) => piecesOf(s, p) * 10 + s.pushed[p]),
          (i) => labelOf(s.names, i),
          "",
          inPlay(s).length === 1 ? `残ったのは ${labelOf(s.names, inPlay(s)[0])}` : "残ったこま（×10）＋押し出した数",
        )
      : null,
  // CPU：ほかの人のコマを押し出せる手。自分のコマがはしにいない手（次に小さくなる土俵のはし）
  cpuAction: (s, p, seed) => {
    const layer = layerOf(s);
    const moves: PushAction[] = [];
    s.cells.forEach((c, from) => {
      if (c === p) for (let dir = 0; dir < 4; dir++) if (pushFrom(s.cells, from, dir, layer)) moves.push({ type: "push", from, dir });
    });
    const safe = roundsToShrink(s) === 1 ? layer + 1 : layer;
    const edge = (cells: number[]) =>
      cells.reduce((a, c, i) => {
        if (c !== p) return a;
        const { r, c: cc } = rcOf(G, i);
        return a + (inRing(Math.min(MAX_LAYER, safe + 1), r, cc) ? 0 : !inRing(safe, r, cc) ? 5 : 1);
      }, 0);
    return pickBest(moves, (m) => {
      const r = pushFrom(s.cells, m.from, m.dir, layer)!;
      return r.out.filter((x) => x !== p).length * 10 - r.out.filter((x) => x === p).length * 12 - edge(r.cells) * 2;
    }, seededRandom(seed));
  },
});

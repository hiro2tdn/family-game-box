import { pickBest } from "../../platform/kit/cpu";
import { neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * れんさばくはつ：あいているマスか自分のマスに、たまを1つおく。たまがとなりのマスの数と同じになると、ばくはつして
 * となりのマスに1つずつとびちり、そのマスを自分の色にする。とびちった先でもばくはつがつづく（れんさ）。
 * みんながおいたあとに、マスがなくなった人はおしまい。最後までのこった人の勝ち
 */
export const G = { cols: 5, rows: 7 };
export const MAX_MOVES = 120;

export interface ChainState extends PartyBase {
  count: number[];
  owner: number[];
  turn: number;
  moves: number;
  /** 1回でもおいた人 */
  played: boolean[];
  out: boolean[];
  last: number;
  /** 直前のばくはつの回数 */
  blasts: number;
}
export type ChainAction = { type: "put"; at: number };

export const capOf = (i: number) => neighborsOf(G, i).length;
export const cellsOf = (s: { owner: number[] }, p: number) => s.owner.filter((o) => o === p).length;
export const canPut = (s: ChainState, p: number, i: number) => s.owner[i] === -1 || s.owner[i] === p;

/** たまをおいて、ばくはつをすすめる */
export function put(s: ChainState, p: number, at: number): { count: number[]; owner: number[]; blasts: number } {
  const count = s.count.slice();
  const owner = s.owner.slice();
  count[at]++;
  owner[at] = p;
  let blasts = 0;
  const queue = [at];
  while (queue.length && blasts < 400) {
    const i = queue.shift()!;
    if (count[i] < capOf(i)) continue;
    count[i] -= capOf(i);
    if (count[i] === 0) owner[i] = -1;
    blasts++;
    for (const j of neighborsOf(G, i)) {
      count[j]++;
      owner[j] = p;
      if (count[j] >= capOf(j)) queue.push(j);
    }
    if (count[i] >= capOf(i)) queue.push(i);
    // みんな自分の色になったら、そこでとめる
    if (owner.every((o) => o === -1 || o === p) && blasts > 3) break;
  }
  return { count, owner, blasts };
}
export const alive = (s: ChainState) => s.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
export const isOver = (s: ChainState) => alive(s).length <= 1 || s.moves >= MAX_MOVES;

export const rules = defineRules<ChainState, ChainAction, Record<string, never>>({
  id: "chain",
  name: "れんさばくはつ",
  category: "board",
  description: "たまをおいて、いっぱいになったらばくはつ！ となりのマスをうばいながら、れんさでどんどん広がる（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番に、あいているマスか自分の色のマスにたまを1つおきます。",
    "マスのたまが、そのマスのとなりの数（すみは2、へりは3、まん中は4）になると、ばくはつしてとなりに1つずつとびちり、そのマスは自分の色になります。とびちった先がいっぱいになると、またばくはつ（れんさ）。",
    "みんなが1回ずつおいたあとで、自分の色のマスがなくなったらおしまい。最後までのこった人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const n = G.cols * G.rows;
    return { ...base, count: Array(n).fill(0), owner: Array(n).fill(-1), turn: 0, moves: 0, played: Array(base.players).fill(false), out: Array(base.players).fill(false), last: -1, blasts: 0 };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "put" || !Number.isInteger(a.at) || a.at < 0 || a.at >= s.owner.length || !canPut(s, player, a.at)) return { ok: false, reason: "そこにはおけません" };
    const r = put(s, player, a.at);
    const played = s.played.map((x, i) => x || i === player);
    const out = s.out.map((o, i) => o || (played[i] && r.owner.every((w) => w !== i)));
    const next: ChainState = { ...s, ...r, played, out, moves: s.moves + 1, last: a.at };
    let t = player;
    for (let k = 0; k < s.players; k++) {
      t = nextSeat(s, t);
      if (!out[t]) break;
    }
    return { ok: true, state: { ...next, turn: t } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(Array.from({ length: s.players }, (_x, p) => cellsOf(s, p)), (i) => labelOf(s.names, i), "マス", alive(s).length <= 1 ? "最後までのこった" : "マスの数") : null),
  // CPU：おいたあとに自分のマスがいちばん多くなるところ。いっぱい手前のマスを大事に
  cpuAction: (s, p, seed) => {
    const opts = s.owner.map((_o, i) => i).filter((i) => canPut(s, p, i));
    const at = pickBest(opts, (i) => {
      const r = put(s, p, i);
      const mine = cellsOf(r, p);
      const danger = neighborsOf(G, i).some((j) => r.owner[j] >= 0 && r.owner[j] !== p && r.count[j] === capOf(j) - 1) ? 3 : 0;
      return mine * 2 - danger + (capOf(i) === 2 ? 1 : 0);
    }, seededRandom(seed));
    return { type: "put", at };
  },
});

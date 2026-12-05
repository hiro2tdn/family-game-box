import { pickBest } from "../../platform/kit/cpu";
import { floodFrom, neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * にわづくり：まん中の4まいのタイル（花かいけ）から1まいとって、自分の 3×4 のにわにおく。
 * 同じ色の花がつながるほど点が高い。いけは、となりの花の色の数だけ点。にわがうまったらおわり
 */
export const G = { cols: 3, rows: 4 };
export const FLOWERS = ["#d4463c", "#f2c230", "#3f7fc8", "#d0508e"];
export const FLOWER_NAMES = ["あか", "きいろ", "あお", "ピンク"];
export const POND = 4;
export const MARKET = 4;
export interface GardenState extends PartyBase {
  bag: number[];
  market: number[];
  gardens: number[][];
  turn: number;
  last: { seat: number; at: number } | null;
}
export type GardenAction = { type: "place"; tile: number; at: number };

/** つながった花の数 → 点 */
export const groupPoints = (n: number) => (n <= 1 ? 0 : n === 2 ? 2 : n === 3 ? 4 : n === 4 ? 7 : 10 + (n - 5) * 3);
export function scoreOf(g: number[]): number {
  let p = 0;
  const seen = new Set<number>();
  g.forEach((t, i) => {
    if (t < 0 || seen.has(i)) return;
    if (t === POND) {
      p += new Set(neighborsOf(G, i).map((j) => g[j]).filter((x) => x >= 0 && x !== POND)).size * 2;
      return;
    }
    const grp = floodFrom(G, i, (j) => g[j] === t);
    grp.forEach((j) => seen.add(j));
    p += groupPoints(grp.length);
  });
  return p;
}
export const isOver = (s: GardenState) => s.gardens.every((g) => g.every((t) => t >= 0));

export const rules = defineRules<GardenState, GardenAction, Record<string, never>>({
  id: "garden",
  name: "にわづくり",
  category: "board",
  description: "まん中のタイルを1まいずつとって、自分のにわに花をうえる。同じ色の花をつなげるほど高い点（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番に、まん中の4まいから1まいえらび、自分のにわ（3×4）のあいているところにおきます。とった分は袋から足されます。",
    "同じ色の花がたて・よこにつながったまとまりは、2こで2点・3こで4点・4こで7点・5こで10点（そのあと1こごとに+3）。",
    "いけは、となりにある花の色の数×2点。にわがぜんぶうまったらおわり。点の多い人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const bag = shuffled([...FLOWERS.flatMap((_f, k) => Array(14).fill(k)), ...Array(8).fill(POND)], seededRandom(seed));
    return { ...base, bag: bag.slice(MARKET), market: bag.slice(0, MARKET), gardens: Array.from({ length: base.players }, () => Array(G.cols * G.rows).fill(-1)), turn: 0, last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "place" || !Number.isInteger(a.tile) || a.tile < 0 || a.tile >= s.market.length || s.gardens[player][a.at] !== -1) return { ok: false, reason: "そこにはおけません" };
    const t = s.market[a.tile];
    const market = s.market.filter((_x, k) => k !== a.tile);
    const bag = s.bag.slice();
    if (bag.length) market.push(bag.shift()!);
    return { ok: true, state: { ...s, bag, market, gardens: s.gardens.map((g, i) => (i === player ? g.map((x, k) => (k === a.at ? t : x)) : g)), turn: nextSeat(s, player), last: { seat: player, at: a.at } } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(s.gardens.map(scoreOf), (i) => labelOf(s.names, i), "点", "にわの点") : null),
  // CPU：点がいちばんふえるタイルとおき場所
  cpuAction: (s, p, seed) => {
    const opts: GardenAction[] = [];
    s.market.forEach((_t, tile) => s.gardens[p].forEach((x, at) => x === -1 && opts.push({ type: "place", tile, at })));
    const base = scoreOf(s.gardens[p]);
    return pickBest(opts, (o) => {
      const g = s.gardens[p].map((x, k) => (k === o.at ? s.market[o.tile] : x));
      // まだつながりそうな同じ色のとなりも少し高く見る
      const near = neighborsOf(G, o.at).filter((j) => g[j] === s.market[o.tile]).length * 0.5;
      return scoreOf(g) - base + near;
    }, seededRandom(seed));
  },
});

import { pickBest } from "../../platform/kit/cpu";
import { floodFrom, neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { HIDDEN, hideAll } from "../../platform/kit/hide";

/**
 * 庭づくり：真ん中の4枚のタイル（花かいけ）から1枚とって、自分の 3×4 のにわに置く。
 * 同じ色の花がつながるほど点が高い。いけは、隣の花の色の数だけ点。にわがうまったらおわり
 */
export const G = { cols: 3, rows: 4 };
export const FLOWERS = ["#d4463c", "#f2c230", "#3f7fc8", "#d0508e"];
export const FLOWER_NAMES = ["赤", "黄色", "青", "ピンク"];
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
  name: "庭づくり",
  category: "territory",
  description: "真ん中のタイルを1枚ずつ取って、自分のにわに花をうえる。同じ色の花をつなげるほど高い点",
  howToPlay: [
    "自分の番に、真ん中の4枚から1枚えらび、自分のにわ（3×4）の空いているところにおきます。取った分は袋から足されます。",
    "同じ色の花が縦・横につながったまとまりは、2個で2点・3個で4点・4個で7点・5個で10点（そのあと1こごとに+3）。",
    "いけは、隣にある花の色の数×2点。にわが全部うまったらおわり。点の多い人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const bag = shuffled([...FLOWERS.flatMap((_f, k) => Array(14).fill(k)), ...Array(8).fill(POND)], seededRandom(seed));
    return { ...base, bag: bag.slice(MARKET), market: bag.slice(0, MARKET), gardens: Array.from({ length: base.players }, () => Array(G.cols * G.rows).fill(-1)), turn: 0, last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "place" || !Number.isInteger(a.tile) || a.tile < 0 || a.tile >= s.market.length || s.gardens[player][a.at] !== -1) return { ok: false, reason: "そこには置けません" };
    const t = s.market[a.tile];
    const market = s.market.filter((_x, k) => k !== a.tile);
    const bag = s.bag.slice();
    if (bag.length) market.push(bag.shift()!);
    return { ok: true, state: { ...s, bag, market, gardens: s.gardens.map((g, i) => (i === player ? g.map((x, k) => (k === a.at ? t : x)) : g)), turn: nextSeat(s, player), last: { seat: player, at: a.at } } };
  }),
  // 袋の中（この先に出るタイル）は隠す
  view: (s) => ({ ...s, bag: hideAll(s.bag, HIDDEN) }),
  getResult: (s) => (isOver(s) ? rankResult(s.gardens.map(scoreOf), (i) => labelOf(s.names, i), "点", "にわの点") : null),
  // CPU：点が一番ふえるタイルとおき場所
  cpuAction: (s, p, seed) => {
    const opts: GardenAction[] = [];
    s.market.forEach((_t, tile) => s.gardens[p].forEach((x, at) => x === -1 && opts.push({ type: "place", tile, at })));
    const base = scoreOf(s.gardens[p]);
    return pickBest(opts, (o) => {
      const g = s.gardens[p].map((x, k) => (k === o.at ? s.market[o.tile] : x));
      // まだつながりそうな同じ色の隣も少し高く見る
      const near = neighborsOf(G, o.at).filter((j) => g[j] === s.market[o.tile]).length * 0.5;
      return scoreOf(g) - base + near;
    }, seededRandom(seed));
  },
});

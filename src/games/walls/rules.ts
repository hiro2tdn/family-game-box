import { pickBest } from "../../platform/kit/cpu";
import { idxOf, neighborsOf, rcOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * かべおきレース：自分のこまを、むかいの辺まで先に進めた人の勝ち。
 * 番ごとに「1マス進む」か「かべを1つ置く」。かべで、だれかのゴールへの道をぜんぶふさぐことはできない
 */
export const G = { cols: 7, rows: 7 };
export const WALLS = 4;
export const MAX_TURNS = 40;

export interface WallsState extends PartyBase {
  pos: number[];
  walls: boolean[];
  wallsLeft: number[];
  turn: number;
  turns: number;
  winner: number;
  last: { seat: number; kind: "move" | "wall"; at: number } | null;
}
/** stay：進めるマスも置けるかべもないとき（ほかのこまにかこまれたとき）だけ */
export type WallsAction = { type: "move"; to: number } | { type: "wall"; at: number } | { type: "stay" };

const mid = Math.floor(G.cols / 2);
/** 席のスタート：下・上・左・右の辺のまん中 */
const START = [idxOf(G, G.rows - 1, mid), idxOf(G, 0, mid), idxOf(G, mid, 0), idxOf(G, mid, G.cols - 1)];
/** 席のゴールの辺にあるか */
export function atGoal(seat: number, i: number): boolean {
  const { r, c } = rcOf(G, i);
  return [r === 0, r === G.rows - 1, c === G.cols - 1, c === 0][seat];
}
export const goalCells = (seat: number) => Array.from({ length: G.cols * G.rows }, (_, i) => i).filter((i) => atGoal(seat, i));

/** ゴールまでのいちばん短い歩数（行けなければ Infinity）。かべだけをさける */
export function distOf(walls: boolean[], seat: number, from: number): number {
  const dist = new Map([[from, 0]]);
  const q = [from];
  while (q.length) {
    const i = q.shift()!;
    if (atGoal(seat, i)) return dist.get(i)!;
    for (const n of neighborsOf(G, i))
      if (!walls[n] && !dist.has(n)) {
        dist.set(n, dist.get(i)! + 1);
        q.push(n);
      }
  }
  return Infinity;
}

/** 動けるマス（となりの空きマス。となりにこまがいれば、そのむこうへとびこえ） */
export function stepsOf(s: WallsState, p: number): number[] {
  const out: number[] = [];
  const { r, c } = rcOf(G, s.pos[p]);
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let [rr, cc] = [r + dr, c + dc];
    if (rr < 0 || rr >= G.rows || cc < 0 || cc >= G.cols) continue;
    let i = idxOf(G, rr, cc);
    if (s.pos.includes(i)) {
      [rr, cc] = [rr + dr, cc + dc];
      if (rr < 0 || rr >= G.rows || cc < 0 || cc >= G.cols) continue;
      i = idxOf(G, rr, cc);
    }
    if (!s.walls[i] && !s.pos.includes(i)) out.push(i);
  }
  return out;
}

/** かべを置けるか（空きマスで、みんなのゴールへの道がのこる） */
export function canWall(s: WallsState, p: number, at: number): boolean {
  if (s.wallsLeft[p] <= 0 || s.walls[at] || s.pos.includes(at)) return false;
  const walls = s.walls.map((w, i) => w || i === at);
  return s.pos.every((from, q) => distOf(walls, q, from) < Infinity);
}

export const isOver = (s: WallsState) => s.winner >= 0 || s.turns >= MAX_TURNS * s.players;

export const rules = defineRules<WallsState, WallsAction, Record<string, never>>({
  id: "walls",
  name: "かべおきレース",
  category: "board",
  description: "自分のこまを、むかいの辺まで先に進めた人の勝ち。かべを置いて、ほかの人の道を遠回りさせよう（2〜4人。足りない席は CPU）",
  howToPlay: [
    "みんな辺のまん中からスタートし、むかいの辺（うすく色がついたところ）をめざします。",
    "自分の番に、こまを1マス（たて・よこ）進めるか、空いているマスにかべを1つ置きます。となりにこまがいたら、とびこえられます。",
    `かべは1人${WALLS}こまで。だれかのゴールへの道をぜんぶふさぐ置き方はできません。`,
    `先にむかいの辺に着いた人の勝ち。1人${MAX_TURNS}回ずつでおわらないときは、ゴールに近い人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, pos: START.slice(0, base.players), walls: Array(G.cols * G.rows).fill(false), wallsLeft: Array(base.players).fill(WALLS), turn: 0, turns: 0, winner: -1, last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    const base = { turn: nextSeat(s, player), turns: s.turns + 1 };
    if (a?.type === "move" && stepsOf(s, player).includes(a.to)) {
      const pos = s.pos.map((x, i) => (i === player ? a.to : x));
      return { ok: true, state: { ...s, ...base, pos, winner: atGoal(player, a.to) ? player : -1, last: { seat: player, kind: "move", at: a.to } } };
    }
    if (a?.type === "wall" && Number.isInteger(a.at) && canWall(s, player, a.at)) {
      return {
        ok: true,
        state: { ...s, ...base, walls: s.walls.map((w, i) => w || i === a.at), wallsLeft: s.wallsLeft.map((x, i) => (i === player ? x - 1 : x)), last: { seat: player, kind: "wall", at: a.at } },
      };
    }
    if (a?.type === "stay" && !stepsOf(s, player).length && !s.walls.some((_w, i) => canWall(s, player, i))) {
      return { ok: true, state: { ...s, ...base, last: null } };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          s.pos.map((x, p) => distOf(s.walls, p, x)),
          (i) => labelOf(s.names, i),
          "マス",
          s.winner >= 0 ? `${labelOf(s.names, s.winner)}がゴール！（のこりの歩数）` : "ゴールまでのこりの歩数",
          true,
        )
      : null,
  // CPU：自分がいちばん近ければ進む。だれかが近いときは、その人をいちばん遠回りさせるかべ
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const d = s.pos.map((x, q) => distOf(s.walls, q, x));
    const rival = pickBest(d.map((_x, q) => q).filter((q) => q !== p), (q) => -d[q], rand);
    const steps = stepsOf(s, p);
    const bestStep = steps.length ? pickBest(steps, (to) => -distOf(s.walls, p, to), rand) : -1;
    if ((d[rival] < d[p] || (d[rival] <= 2 && d[p] > 1)) && s.wallsLeft[p] > 0) {
      const cands = s.walls.map((_w, i) => i).filter((i) => canWall(s, p, i));
      const at = pickBest(cands, (i) => {
        const walls = s.walls.map((w, k) => w || k === i);
        return distOf(walls, rival, s.pos[rival]) - d[rival] - (distOf(walls, p, s.pos[p]) - d[p]);
      }, rand);
      const walls = s.walls.map((w, k) => w || k === at);
      if (cands.length && distOf(walls, rival, s.pos[rival]) > d[rival]) return { type: "wall", at };
    }
    if (bestStep >= 0) return { type: "move", to: bestStep };
    const cands = s.walls.map((_w, i) => i).filter((i) => canWall(s, p, i));
    return cands.length ? { type: "wall", at: cands[0] } : { type: "stay" };
  },
});

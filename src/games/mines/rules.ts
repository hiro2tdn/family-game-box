import { pick } from "../../platform/kit/cpu";
import { DIRS8, floodFrom, neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * じらいさがし：順番にマスをあけていく。あけたマスの数だけ点。じらいをあけたら5点へる。
 * 数字は、まわり8マスのじらいの数
 */
export const G = { cols: 8, rows: 10 };
export const MINES = 13;
export const PENALTY = 5;

export interface MinesState extends PartyBase {
  mines: boolean[];
  /** あいたマス：あけた席（まだなら -1） */
  open: number[];
  scores: number[];
  turn: number;
  last: { seat: number; at: number; boom: boolean; count: number } | null;
}
export type MinesAction = { type: "open"; at: number };

export const countAt = (s: { mines: boolean[] }, i: number) => neighborsOf(G, i, DIRS8).filter((j) => s.mines[j]).length;
export const isOver = (s: MinesState) => s.mines.every((m, i) => m || s.open[i] >= 0);

export const rules = defineRules<MinesState, MinesAction, Record<string, never>>({
  id: "mines",
  name: "じらいさがし",
  category: "board",
  description: "順番にマスをあけていく。あいたマスの数だけ点。でも、じらいをあけたら点がへる（2〜4人。足りない席は CPU）",
  howToPlay: [
    `盤には${MINES}こ、じらいがかくれています。自分の番に、マスを1つあけます。`,
    "あいたマスの数字は、まわり8マスにあるじらいの数。0なら、まわりも自動でひらきます。",
    `あいたマスの数だけ点がもらえます。じらいをあけたら${PENALTY}点へります。`,
    "じらいでないマスがぜんぶあいたらおわり。点の多い人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const at = new Set(shuffled(Array.from({ length: G.cols * G.rows }, (_, i) => i), seededRandom(seed)).slice(0, MINES));
    return { ...base, mines: Array.from({ length: G.cols * G.rows }, (_, i) => at.has(i)), open: Array(G.cols * G.rows).fill(-1), scores: Array(base.players).fill(0), turn: 0, last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "open" || !Number.isInteger(a.at) || a.at < 0 || a.at >= s.open.length || s.open[a.at] >= 0) return { ok: false, reason: "そこはあけられません" };
    const open = [...s.open];
    let gain: number;
    const boom = s.mines[a.at];
    if (boom) {
      open[a.at] = player;
      gain = -PENALTY;
    } else {
      // 0 のマスはつながった 0 と、そのまわりの数字までひらく
      const zero = countAt(s, a.at) === 0 ? floodFrom(G, a.at, (i) => !s.mines[i] && open[i] < 0 && countAt(s, i) === 0, DIRS8) : [a.at];
      const area = new Set(zero);
      for (const z of zero) if (countAt(s, z) === 0) for (const n of neighborsOf(G, z, DIRS8)) if (!s.mines[n] && open[n] < 0) area.add(n);
      for (const i of area) open[i] = player;
      gain = area.size;
    }
    return { ok: true, state: { ...s, open, scores: s.scores.map((x, i) => (i === player ? x + gain : x)), turn: nextSeat(s, player), last: { seat: player, at: a.at, boom, count: gain } } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "あけたマスの点") : null),
  // CPU：数字から「ぜったい安全」なマスがあればあける。なければ、あいたマスから遠いマス
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    const closed = s.open.map((o, i) => (o < 0 ? i : -1)).filter((i) => i >= 0);
    const safe = new Set<number>();
    const danger = new Set<number>();
    s.open.forEach((o, i) => {
      if (o < 0 || s.mines[i]) return;
      const around = neighborsOf(G, i, DIRS8);
      const shut = around.filter((j) => s.open[j] < 0);
      const known = around.filter((j) => s.open[j] >= 0 && s.mines[j]).length;
      if (countAt(s, i) === known) shut.forEach((j) => safe.add(j));
      else if (countAt(s, i) - known === shut.length) shut.forEach((j) => danger.add(j));
    });
    const safeList = closed.filter((i) => safe.has(i));
    if (safeList.length) return { type: "open", at: pick(safeList, rand) };
    const ok = closed.filter((i) => !danger.has(i));
    return { type: "open", at: pick(ok.length ? ok : closed, rand) };
  },
});

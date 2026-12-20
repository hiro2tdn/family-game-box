import { pick } from "../../platform/kit/cpu";
import { DIRS8, floodFrom, neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN } from "../../platform/kit/hide";
import { turnRules } from "../../platform/kit/turns";

/**
 * おばけ探し：順番にマスを開けていく。点は、自分で開けたマスの数字（0のマスは1点）。おばけを開けたら5点へる。
 * 数字は、周り8マスのおばけの数。0のマスから自動で開いた周りのマスは、だれの点にもならない
 * （大きな空白を開けた人が一気に勝つのを防ぎ、おばけの近くを読み当てるほど点が高い）
 */
export const G = { cols: 8, rows: 10 };
export const MINES = 13;
export const PENALTY = 5;
/** open に入れる「0のマスから自動で開いた」しるし（だれの点でもない） */
export const AUTO = 9;

export interface MinesState extends PartyBase {
  mines: boolean[];
  /** マスの数字（周り8マスのおばけの数）。見え方では、空いていないマスは隠す */
  nums: number[];
  /** 空いたマス：開けた席（まだなら -1、自動で開いたなら AUTO） */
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
  name: "おばけ探し",
  category: "deduce",
  description: "順番にマスを開けていく。開けたマスの数字が点。おばけの近くほど高い点。でも、おばけを開けたら点が減る",
  howToPlay: [
    `盤には${MINES}個、おばけがかくれています。自分の番に、マスを1つ開けます。`,
    "空いたマスの数字は、周り8マスにあるおばけの数。0なら、周りも自動で開きます。",
    `自分で開けたマスの数字が点になります（0のマスは1点）。自動で開いたマスは、だれの点にもなりません。おばけを開けたら${PENALTY}点へります。`,
    "おばけでないマスが全部あいたらおわり。点の多い人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const at = new Set(shuffled(Array.from({ length: G.cols * G.rows }, (_, i) => i), seededRandom(seed)).slice(0, MINES));
    const mines = Array.from({ length: G.cols * G.rows }, (_, i) => at.has(i));
    return { ...base, mines, nums: mines.map((_, i) => countAt({ mines }, i)), open: Array(G.cols * G.rows).fill(-1), scores: Array(base.players).fill(0), turn: 0, last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "open" || !Number.isInteger(a.at) || a.at < 0 || a.at >= s.open.length || s.open[a.at] >= 0) return { ok: false, reason: "そこはあけられません" };
    const open = [...s.open];
    let gain: number;
    const boom = s.mines[a.at];
    if (boom) {
      open[a.at] = player;
      gain = -PENALTY;
    } else {
      // 0 のマスはつながった 0 と、その周りの数字までひらく
      const zero = countAt(s, a.at) === 0 ? floodFrom(G, a.at, (i) => !s.mines[i] && open[i] < 0 && countAt(s, i) === 0, DIRS8) : [a.at];
      const area = new Set(zero);
      for (const z of zero) if (countAt(s, z) === 0) for (const n of neighborsOf(G, z, DIRS8)) if (!s.mines[n] && open[n] < 0) area.add(n);
      for (const i of area) open[i] = AUTO;
      open[a.at] = player;
      gain = Math.max(1, countAt(s, a.at));
    }
    return { ok: true, state: { ...s, open, scores: s.scores.map((x, i) => (i === player ? x + gain : x)), turn: nextSeat(s, player), last: { seat: player, at: a.at, boom, count: gain } } };
  }),
  // 空いていないマスの、おばけと数字は隠す
  view: (s) => ({ ...s, mines: s.mines.map((m, i) => m && s.open[i] >= 0), nums: s.nums.map((n, i) => (s.open[i] >= 0 ? n : HIDDEN)) }),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "開けたマスの数字の点") : null),
  // CPU：数字から「ぜったい安全」なマスがあれば、わかっているおばけに多く接する（数字が大きいはずの）マスをあける。なければ、おばけとわかったマス以外から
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
    if (safeList.length) {
      const known = (i: number) => neighborsOf(G, i, DIRS8).filter((j) => danger.has(j) || (s.open[j] >= 0 && s.mines[j])).length;
      const best = Math.max(...safeList.map(known));
      return { type: "open", at: pick(safeList.filter((i) => known(i) === best), rand) };
    }
    const ok = closed.filter((i) => !danger.has(i));
    return { type: "open", at: pick(ok.length ? ok : closed, rand) };
  },
});

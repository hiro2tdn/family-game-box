import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * あみだづくり：たての線5本のあみだくじ。下のごほうびは見えている。
 * 順番に横の線を1本ずつ足していき（1人3本）、さいごにみんなのあみだをたどって、着いたところのごほうびをもらう
 */
export const LINES = 5;
export const LEVELS = 8;
export const PER_PLAYER = 3;
export const PRIZES = [10, 6, 3, 1, -3];
export const STARTS: Record<number, number[]> = { 2: [1, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4] };
export interface Rung {
  level: number;
  left: number;
  by: number;
}
export interface AmidaState extends PartyBase {
  prizes: number[];
  rungs: Rung[];
  turn: number;
}
export type AmidaAction = { type: "rung"; level: number; left: number };

export const startOf = (s: PartyBase, seat: number) => STARTS[s.players][seat];
/** たどった道（[線, 高さ] のならび）と着いた線 */
export function trace(rungs: Rung[], start: number): { path: [number, number][]; end: number } {
  let x = start;
  const path: [number, number][] = [[x, -0.5]];
  for (let lv = 0; lv < LEVELS; lv++) {
    const r = rungs.find((g) => g.level === lv && (g.left === x || g.left === x - 1));
    if (r) {
      path.push([x, lv]);
      x = r.left === x ? x + 1 : x - 1;
      path.push([x, lv]);
    }
  }
  path.push([x, LEVELS - 0.5]);
  return { path, end: x };
}
export const canAdd = (s: AmidaState, level: number, left: number) =>
  Number.isInteger(level) && Number.isInteger(left) && level >= 0 && level < LEVELS && left >= 0 && left < LINES - 1 && !s.rungs.some((g) => g.level === level && Math.abs(g.left - left) <= 1);
export const isOver = (s: AmidaState) => s.rungs.length >= s.players * PER_PLAYER;
export const prizeOf = (s: AmidaState, seat: number, rungs = s.rungs) => s.prizes[trace(rungs, startOf(s, seat)).end];

export const rules = defineRules<AmidaState, AmidaAction, Record<string, never>>({
  id: "amida",
  name: "あみだづくり",
  category: "mind",
  description: "みんなで横の線を足して、あみだくじを作る。自分は大きいごほうびへ、ほかの人は小さいごほうびへ（3〜4人。足りない席は CPU）",
  howToPlay: [
    "たての線5本のあみだくじ。上にみんなのスタート、下にごほうびの点が見えています。",
    `自分の番に、横の線を1本足します（同じ高さのとなりあう線とはつなげられません）。1人${PER_PLAYER}本。`,
    "ぜんぶ足したら、あみだをたどって、着いたところのごほうびがもらえます。点の多い人の勝ち。今の道は画面に出ています。",
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => ({ ...partyBase(players, names, 3), prizes: shuffled(PRIZES, seededRandom(seed)), rungs: [], turn: 0 }),
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "rung" || !canAdd(s, a.level, a.left)) return { ok: false, reason: "そこには線を足せません" };
    return { ok: true, state: { ...s, rungs: [...s.rungs, { level: a.level, left: a.left, by: player }], turn: nextSeat(s, player) } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(Array.from({ length: s.players }, (_x, p) => prizeOf(s, p)), (i) => labelOf(s.names, i), "点", "着いたところのごほうび") : null),
  // CPU：足したあとの「自分の点 − ほかの人の点の平均」がいちばん大きい線
  cpuAction: (s, p, seed) => {
    const opts: AmidaAction[] = [];
    for (let level = 0; level < LEVELS; level++) for (let left = 0; left < LINES - 1; left++) if (canAdd(s, level, left)) opts.push({ type: "rung", level, left });
    return pickBest(opts, (o) => {
      const rungs = [...s.rungs, { level: o.level, left: o.left, by: p }];
      const others = Array.from({ length: s.players }, (_x, q) => q).filter((q) => q !== p);
      return prizeOf(s, p, rungs) - others.reduce((a, q) => a + prizeOf(s, q, rungs), 0) / others.length;
    }, seededRandom(seed));
  },
});

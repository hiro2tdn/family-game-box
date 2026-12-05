import { pickBest } from "../../platform/kit/cpu";
import { DIRS8, idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import { cornerOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * こおりわり：こおりの上のペンギン。自分の番には、まわり8マスのどこかへ1歩うごき、
 * そのあと好きなこおりを1まいわる（だれもいないところ）。うごけなくなった人から負けで、最後までのこった人の勝ち
 */
export const G = { cols: 6, rows: 7 };

export interface IceState extends PartyBase {
  ice: boolean[];
  at: number[];
  /** まだうごける人 */
  alive: boolean[];
  turn: number;
  phase: "move" | "break";
  /** 負けた順 */
  out: number[];
}
export type IceAction = { type: "move"; to: number } | { type: "break"; at: number };

export function movesOf(s: IceState, seat: number): number[] {
  const { r, c } = rcOf(G, s.at[seat]);
  return DIRS8.filter(([dr, dc]) => inGrid(G, r + dr, c + dc))
    .map(([dr, dc]) => idxOf(G, r + dr, c + dc))
    .filter((i) => s.ice[i] && !s.at.some((a, k) => a === i && s.alive[k]));
}
export const breakable = (s: IceState) => s.ice.map((_x, i) => i).filter((i) => s.ice[i] && !s.at.some((a, k) => a === i && s.alive[k]));
export const isOver = (s: IceState) => s.alive.filter(Boolean).length <= 1;

/** 番を次のうごける人へ。うごけない人はそこで負け（順番がきたときに決まる） */
function advance(s: IceState, from: number): IceState {
  let st = s;
  let seat = from;
  for (let k = 0; k < s.players; k++) {
    seat = nextSeat(st, seat);
    if (!st.alive[seat]) continue;
    if (movesOf(st, seat).length) return { ...st, turn: seat, phase: "move" };
    st = { ...st, alive: st.alive.map((a, i) => (i === seat ? false : a)), out: [...st.out, seat] };
    if (isOver(st)) return st;
  }
  return st;
}

export const rules = defineRules<IceState, IceAction, Record<string, never>>({
  id: "ice",
  name: "こおりわり",
  category: "board",
  description: "1歩うごいて、こおりを1まいわる。まわりのこおりがなくなってうごけなくなったら負け。最後までのこった人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番には、ペンギンをまわり8マス（ななめも）のどこかのこおりへ1歩うごかします。",
    "うごいたあと、だれもいないこおりを1まい好きにわります。われたところには、もう行けません。",
    "自分の番に、うごけるこおりがなかったら負け。最後までのこった人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const rand = seededRandom(seed);
    const ice = Array(G.cols * G.rows).fill(true) as boolean[];
    const at = Array.from({ length: base.players }, (_, k) => cornerOf(G, k));
    // はじめから少しわれている（シードで決まる。ペンギンのいるところと、そのとなりはわらない）
    for (let k = 0; k < 4; k++) {
      const i = Math.floor(rand() * ice.length);
      if (!at.some((a) => Math.abs(rcOf(G, a).r - rcOf(G, i).r) <= 1 && Math.abs(rcOf(G, a).c - rcOf(G, i).c) <= 1)) ice[i] = false;
    }
    return { ...base, ice, at, alive: Array(base.players).fill(true), turn: 0, phase: "move", out: [] };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type === "move" && s.phase === "move") {
      if (!movesOf(s, player).includes(a.to)) return { ok: false, reason: "そこへはうごけません" };
      return { ok: true, state: { ...s, at: s.at.map((x, i) => (i === player ? a.to : x)), phase: "break" } };
    }
    if (a?.type === "break" && s.phase === "break") {
      if (!breakable(s).includes(a.at)) return { ok: false, reason: "そこはわれません" };
      return { ok: true, state: advance({ ...s, ice: s.ice.map((x, i) => (i === a.at ? false : x)) }, player) };
    }
    return { ok: false, reason: "いまはできません" };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getActors: (s) => (isOver(s) ? [] : [s.turn]),
  getResult: (s) => {
    if (!isOver(s)) return null;
    const w = s.alive.findIndex(Boolean);
    return { winner: w, reason: `${labelOf(s.names, w)}が最後までのこった`, details: s.out.length ? [`負けた順：${s.out.map((k) => labelOf(s.names, k)).join("→")}`] : undefined };
  },
  // CPU：うごいた先でうごける場所が多いところへ。わるのは、ほかの人のすぐそばで、その人のうごける数がいちばんへるところ
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (s.phase === "move") {
      return { type: "move", to: pickBest(movesOf(s, p), (to) => movesOf({ ...s, at: s.at.map((x, i) => (i === p ? to : x)) }, p).length, rand) };
    }
    const others = s.at.map((_a, k) => k).filter((k) => k !== p && s.alive[k]);
    return {
      type: "break",
      at: pickBest(breakable(s), (i) => {
        const t = { ...s, ice: s.ice.map((x, k) => (k === i ? false : x)) };
        const mine = movesOf(t, p).length;
        const theirs = Math.min(...others.map((k) => movesOf(t, k).length));
        return mine * 0.5 - theirs * 2;
      }, rand),
    };
  },
});

import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { HIDDEN, hideSeed } from "../../platform/kit/hide";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * 福笑い：1人が目かくし役になって、見えない顔の上に、目・まゆ・はな・くちを1つずつ置く。
 * ほかの人は顔と置く場所が見えていて、「上・下・左・右・そこ！」のボタンで教える（目かくし役の画面に大きく出る）。
 * 置いた場所が正しい場所に近いほど、目かくし役の点が高い（100点まん点）。全員が1回ずつ目かくし役をやって、点が高い人の勝ち
 */
export const PARTS = ["右のまゆ", "左のまゆ", "右の目", "左の目", "はな", "くち"] as const;
export const HINTS = ["up", "down", "left", "right", "ok"] as const;
export type Hint = (typeof HINTS)[number];
/** 顔の大きさは 100×120。正しい場所（seed と回で少しずれる） */
export function targetsOf(seed: number): [number, number][] {
  const rand = seededRandom(seed);
  const j = (v: number, d: number) => Math.round((v + (rand() * 2 - 1) * d) * 10) / 10;
  const eyeY = j(52, 8);
  const gap = j(17, 5);
  const browY = eyeY - j(13, 3);
  return [
    [50 - gap, browY],
    [50 + gap, browY],
    [50 - gap, eyeY],
    [50 + gap, eyeY],
    [j(50, 4), j(72, 5)],
    [j(50, 6), j(90, 5)],
  ];
}
export const faceSeed = (seed: number, round: number) => mixSeed(seed, 500 + round);
/** ずれ（平均のきょり）から点 */
export const scoreOf = (targets: [number, number][], placed: [number, number][]) => {
  const d = targets.reduce((a, [x, y], i) => a + Math.sqrt((x - placed[i][0]) ** 2 + (y - placed[i][1]) ** 2), 0) / targets.length;
  return Math.max(0, Math.round(100 - d * 3));
};

export interface FukuwaraiState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 今の回（0 から）。目かくし役は round の席 */
  round: number;
  /** 今の回の正しい場所（PARTS の順。目かくし役には隠す：どれも [-1, -1]） */
  targets: [number, number][];
  /** この回に置いたパーツ */
  placed: [number, number][];
  scores: number[];
  /** 直前の教え（n は数。同じ教えが続いても、変わったとわかるように） */
  hint: { seat: number; hint: Hint; n: number } | null;
  /** 前の回にできた顔（みんなに見せる） */
  lastFace: { seat: number; round: number; placed: [number, number][]; targets: [number, number][]; score: number } | null;
}
export type FukuwaraiAction = { type: "place"; x: number; y: number } | { type: "hint"; hint: Hint };

export const isOver = (s: FukuwaraiState) => s.round >= s.players;
export const placerOf = (s: FukuwaraiState) => s.round % s.players;

export const rules = defineRules<FukuwaraiState, FukuwaraiAction, Record<string, never>>({
  id: "fukuwarai",
  name: "福笑い",
  category: "classic",
  description: "1人が目かくしでパーツを置き、ほかの人が「上・下・左・右」で教える。正しい場所に近いほど高い点",
  howToPlay: [
    "1人が目かくし役です。顔が見えないまま、目・まゆ・はな・くちを1つずつ置きます。画面を指でなぞって場所を決め、「ここに置く」。",
    "ほかの人には顔と、目かくし役が今どこを触っているかが見えます。「上・下・左・右・そこ！」のボタンで教えてあげてね。目かくし役の画面に大きく出ます。",
    "全部置いたら答え合わせ。正しい場所に近いほど、目かくし役の点が高くなります（100点まん点）。全員が1回ずつ目かくし役をやって、点が高い人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, round: 0, targets: targetsOf(faceSeed(seed, 0)), placed: [], scores: Array(base.players).fill(0), hint: null, lastFace: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    const placer = placerOf(s);
    if (a?.type === "hint") {
      if (player === placer || !HINTS.includes(a.hint)) return { ok: false, reason: "その操作はできません" };
      return { ok: true, state: { ...s, hint: { seat: player, hint: a.hint, n: (s.hint?.n ?? 0) + 1 } } };
    }
    if (a?.type !== "place" || player !== placer) return { ok: false, reason: "その操作はできません" };
    if (typeof a.x !== "number" || typeof a.y !== "number" || !(a.x >= 0 && a.x <= 100 && a.y >= 0 && a.y <= 120)) return { ok: false, reason: "そこには置けません" };
    const placed: [number, number][] = [...s.placed, [Math.round(a.x * 10) / 10, Math.round(a.y * 10) / 10]];
    if (placed.length < PARTS.length) return { ok: true, state: { ...s, placed, hint: null } };
    const score = scoreOf(s.targets, placed);
    return {
      ok: true,
      state: {
        ...s,
        round: s.round + 1,
        targets: targetsOf(faceSeed(s.seed, s.round + 1)),
        placed: [],
        hint: null,
        scores: s.scores.map((v, i) => (i === player ? score : v)),
        lastFace: { seat: player, round: s.round, placed, targets: s.targets, score },
      },
    };
  },
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : Array.from({ length: s.players }, (_, i) => i)),
  quietAction: (a) => a?.type === "hint",
  view: (s, seat) => ({ ...hideSeed(s), targets: seat === placerOf(s) ? s.targets.map(() => [HIDDEN, HIDDEN]) : s.targets }),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "作った顔の点") : null),
  // CPU（テスト用）：目かくし役は正しい場所の近くに置く。教える人は、正しい場所への向きを教える
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const [tx, ty] = s.targets[s.placed.length];
    if (p === placerOf(s)) return { type: "place", x: Math.max(0, Math.min(100, tx + (rand() * 2 - 1) * 12)), y: Math.max(0, Math.min(120, ty + (rand() * 2 - 1) * 12)) };
    return { type: "hint", hint: HINTS[Math.floor(rand() * HINTS.length)] };
  },
});

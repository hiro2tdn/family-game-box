/**
 * 「みんなで同時にえらぶ」型のゲームの共通のルール。
 * ラウンドごとに、みんなが同時に1つえらぶ（ほかの人のえらんだものは、みんながえらぶまで見えない）。
 * みんながえらんだら resolve で点を決め、次のラウンドへ。決まった回数（または endEarly）で終わり、合計点で順位を決める。
 * ゲームは choices（えらべるもの）・resolve（点の決め方）・cpuPick（CPU のえらび方）を書くだけでよい
 */
import { mixSeed, seededRandom } from "../random";
import { rankResult } from "../ranking";
import type { GameCategory, GameResult, GameRules } from "../types";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "./party";

export type Pick = number | string;

export interface RoundsState<X = null> extends PartyBase {
  seed: number;
  rounds: number;
  round: number;
  /** 今のラウンドでえらんだもの（まだなら null） */
  picks: (Pick | null)[];
  scores: number[];
  /** ゲームごとの状態（手札・場の数など） */
  extra: X;
  /** これまでのラウンド（えらんだもの・点・ひとこと） */
  history: { picks: Pick[]; points: number[]; note: string }[];
}

export type RoundsAction = { type: "pick"; value: Pick };

export interface RoundsSpec<X = null> {
  id: string;
  /** いちばん少ない席の数（任意。既定は2。2人だとつまらないゲームは3にする。足りない席は CPU） */
  minSeats?: number;
  name: string;
  description: string;
  category: GameCategory;
  howToPlay: string[];
  /** ラウンドの数（人数で変えてもよい） */
  rounds: number | ((players: number) => number);
  unit: string;
  lowerWins?: boolean;
  /** ゲームごとの状態のはじめ（rand はシードから） */
  init?(players: number, rand: () => number): X;
  /** その席が今えらべるもの */
  choices(s: RoundsState<X>, seat: number): Pick[];
  /** みんながえらんだあと：席ごとの点・新しいゲームの状態・ひとこと（例：「グーの勝ち」） */
  resolve(s: RoundsState<X>, picks: Pick[], rand: () => number): { points: number[]; extra?: X; note: string };
  /** CPU のえらび方（rand はシードから） */
  cpuPick(s: RoundsState<X>, seat: number, rand: () => number): Pick;
  /** 決まった回数の前に終わるか（任意） */
  endEarly?(s: RoundsState<X>): boolean;
  /** 順位を決める点（任意。省略は scores） */
  finalScores?(s: RoundsState<X>): number[];
  /** 終わりの理由（任意） */
  reason?(s: RoundsState<X>): string;
}

export const roundsOver = <X>(spec: RoundsSpec<X>, s: RoundsState<X>): boolean => s.round >= s.rounds || !!spec.endEarly?.(s);

export function roundsRules<X>(spec: RoundsSpec<X>): GameRules<RoundsState<X>, RoundsAction, Record<string, never>> & { spec: RoundsSpec<X> } {
  return {
    spec,
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: spec.category,
    howToPlay: [...spec.howToPlay, "みんな同時にえらびます。ほかの人が何をえらんだかは、みんながえらび終わるまで見えません。", PARTY_HOWTO],
    ...partyRules(spec.minSeats ?? 2),
    cpuAction: (s, p, seed) => ({ type: "pick", value: spec.cpuPick(s, p, seededRandom(seed)) }),
    defaultOptions: {},
    createInitialState: (_o, seed, players, names) => {
      const base = partyBase(players, names, spec.minSeats ?? 2);
      const rounds = typeof spec.rounds === "number" ? spec.rounds : spec.rounds(base.players);
      return {
        ...base,
        seed,
        rounds,
        round: 0,
        picks: Array(base.players).fill(null),
        scores: Array(base.players).fill(0),
        extra: (spec.init ? spec.init(base.players, seededRandom(mixSeed(seed, 1))) : null) as X,
        history: [],
      };
    },
    applyAction: (s, a, player) => {
      if (roundsOver(spec, s)) return { ok: false, reason: "ゲームはもう終わっています" };
      if (a?.type !== "pick" || (typeof a.value !== "number" && typeof a.value !== "string")) return { ok: false, reason: "その操作はできません" };
      if (s.picks[player] !== null) return { ok: false, reason: "もうえらびました" };
      if (!spec.choices(s, player).includes(a.value)) return { ok: false, reason: "それはえらべません" };
      const picks = s.picks.map((x, i) => (i === player ? a.value : x));
      if (picks.some((x) => x === null)) return { ok: true, state: { ...s, picks } };
      const all = picks as Pick[];
      const r = spec.resolve({ ...s, picks }, all, seededRandom(mixSeed(s.seed, 500 + s.round)));
      return {
        ok: true,
        state: {
          ...s,
          round: s.round + 1,
          picks: Array(s.players).fill(null),
          scores: s.scores.map((x, i) => x + (r.points[i] ?? 0)),
          extra: r.extra !== undefined ? r.extra : s.extra,
          history: [...s.history, { picks: all, points: r.points, note: r.note }],
        },
      };
    },
    getTurn: () => -1,
    getActors: (s) => (roundsOver(spec, s) ? [] : s.picks.map((x, i) => (x === null ? i : -1)).filter((i) => i >= 0)),
    getResult: (s): GameResult | null =>
      roundsOver(spec, s)
        ? rankResult(spec.finalScores?.(s) ?? s.scores, (i) => labelOf(s.names, i), spec.unit, spec.reason?.(s) ?? `${s.history.length}回の合計`, spec.lowerWins)
        : null,
  };
}

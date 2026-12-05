/**
 * 「みんなで同時にチャレンジ」型のゲームの共通のルール。
 * みんな同じ課題（シードで決まる）に、それぞれの画面で同時に挑み、点（または時間）を送る。
 * 全員が送ったら次のラウンド。決まった回数のあと、合計がいちばんよい人の勝ち。
 * 課題の中身（画面と点の数え方）はゲームの Play 部品が受け持ち、ここは点を集めるだけ。
 * CPU は cpuScore で点を決める（シードで決まる）
 */
import { mixSeed, seededRandom } from "../random";
import { rankResult } from "../ranking";
import type { GameCategory, GameResult, GameRules } from "../types";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "./party";

export interface ChallengeState extends PartyBase {
  seed: number;
  rounds: number;
  /** 今のラウンド（0 から） */
  round: number;
  /** scores[ラウンド][席]（まだなら null） */
  scores: (number | null)[][];
}

export type ChallengeAction = { type: "score"; value: number };

export interface ChallengeSpec {
  id: string;
  name: string;
  description: string;
  category: GameCategory;
  howToPlay: string[];
  rounds: number;
  /** 点の範囲（送られた点はこの範囲に収める） */
  min: number;
  max: number;
  /** true なら小さい方がよい（時間など） */
  lowerWins?: boolean;
  /** 点の単位（「点」「びょう」など） */
  unit: string;
  /** CPU の点（rand はシードから。round はラウンド） */
  cpuScore(rand: () => number, round: number): number;
  /** 点の見せ方（任意。たとえば時間を小数1けたで） */
  format?(value: number): string;
}

/** ラウンドごとの課題のシード（どの画面でも同じ課題になる） */
export const roundSeed = (s: ChallengeState, round = s.round): number => mixSeed(s.seed, 1000 + round);

export const totalsOf = (s: ChallengeState): number[] =>
  Array.from({ length: s.players }, (_, p) => s.scores.reduce((a, row) => a + (row[p] ?? 0), 0));

export const challengeOver = (s: ChallengeState): boolean => s.round >= s.rounds;

export function challengeRules(spec: ChallengeSpec): GameRules<ChallengeState, ChallengeAction, Record<string, never>> & { spec: ChallengeSpec } {
  const fmt = spec.format ?? ((v: number) => String(v));
  return {
    spec,
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: spec.category,
    howToPlay: [...spec.howToPlay, `${spec.rounds}回チャレンジして、合計で${spec.lowerWins ? "いちばん少ない" : "いちばん多い"}人の勝ち。みんな同じ課題に、同時に挑みます。`, PARTY_HOWTO],
    ...partyRules(),
    // CPU の点はシードで決まる（人のように、ときどきうまく、ときどきへた）
    cpuAction: (s, _p, seed) => ({ type: "score", value: clamp(spec.cpuScore(seededRandom(seed), s.round), spec) }),
    defaultOptions: {},
    createInitialState: (_o, seed, players, names) => {
      const base = partyBase(players, names);
      return { ...base, seed, rounds: spec.rounds, round: 0, scores: Array.from({ length: spec.rounds }, () => Array(base.players).fill(null)) };
    },
    applyAction: (s, a, player) => {
      if (challengeOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
      if (a?.type !== "score" || typeof a.value !== "number" || !Number.isFinite(a.value)) return { ok: false, reason: "その操作はできません" };
      if (s.scores[s.round][player] !== null) return { ok: false, reason: "このラウンドはもう送りました" };
      const scores = s.scores.map((row, r) => (r === s.round ? row.map((x, p) => (p === player ? clamp(a.value, spec) : x)) : row));
      const done = scores[s.round].every((x) => x !== null);
      return { ok: true, state: { ...s, scores, round: done ? s.round + 1 : s.round } };
    },
    getTurn: () => -1,
    getActors: (s) => (challengeOver(s) ? [] : s.scores[s.round].map((x, p) => (x === null ? p : -1)).filter((p) => p >= 0)),
    getResult: (s): GameResult | null =>
      challengeOver(s) ? rankResult(totalsOf(s).map(round2), (i) => labelOf(s.names, i), spec.unit, `${spec.rounds}回の合計`, spec.lowerWins, fmt) : null,
  };
}

const round2 = (v: number) => Math.round(v * 100) / 100;

function clamp(v: number, spec: ChallengeSpec): number {
  return round2(Math.max(spec.min, Math.min(spec.max, v)));
}

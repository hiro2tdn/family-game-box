/**
 * 「みんなで同時にチャレンジ」型のゲームの共通のルール。
 * みんな同じ課題（シードで決まる）に、それぞれの画面で同時に挑み、点（または時間）を送る。
 * 全員が送ったら次のラウンド。決まった回数のあと、合計が一番よい人の勝ち。
 * 課題の中身（画面と点の数え方）はゲームの Play 部品が受け持ち、ここは点を集めるだけ。
 * cpuScore はテストで自動で遊ぶときの点（シードで決まる）
 */
import { mixSeed, seededRandom } from "../random";
import { rankResult } from "../ranking";
import type { GameCategory, GameResult, GameRules } from "../types";
import { hideSeed } from "./hide";
import { labelOf, partyBase, partyRules, type PartyBase } from "./party";

export interface ChallengeState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  rounds: number;
  /** 今のラウンド（0 から） */
  round: number;
  /** これまでと今のラウンドの課題の種（roundSeeds[ラウンド]。この先のラウンドの分は入れない） */
  roundSeeds: number[];
  /** scores[ラウンド][席]（まだなら null） */
  scores: (number | null)[][];
  /**
   * shots[ラウンド][席]：終わったときの様子（任意。ゲームの Shot 部品で、ラウンドの結果の絵にする。送らなかったら null）。
   * 前の版の状態にはない
   */
  shots?: unknown[][];
  /** ゲームの準備で選んだ設定（spec.settings のあるゲームだけ。設定の key ごとの値） */
  settings?: ChallengeOptions;
}

/** 開始オプション：設定の key ごとに選んだ値（spec.settings のないゲームは空） */
export type ChallengeOptions = Record<string, number>;

/** ゲームの準備で選ぶ設定の1つ */
export interface ChallengeSetting {
  key: string;
  legend: string;
  choices: { value: number; label: string }[];
  initial: number;
}

/** shot は終わったときの様子（任意。ゲームごとの形。JSON で SHOT_MAX 文字まで） */
export type ChallengeAction = { type: "score"; value: number; shot?: unknown };

/** shot の大きさの上限（JSON の文字数）。こえたら捨てる */
export const SHOT_MAX = 2000;

/** 送られた shot を確かめる（JSON にできて、大きすぎなければそのまま。ほかは null） */
export function cleanShot(shot: unknown): unknown {
  if (shot === undefined || shot === null) return null;
  try {
    const json = JSON.stringify(shot);
    return json !== undefined && json.length <= SHOT_MAX ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}

/** そのラウンドのその席の shot（なければ null） */
export const shotOf = (s: ChallengeState, round: number, seat: number): unknown => s.shots?.[round]?.[seat] ?? null;

export interface ChallengeSpec {
  id: string;
  name: string;
  description: string;
  category: GameCategory;
  howToPlay: string[];
  rounds: number;
  /** true なら、一人でも遊べる（CPU は入らない。任意） */
  solo?: boolean;
  /** 点の範囲（送られた点はこの範囲に収める） */
  min: number;
  max: number;
  /** true なら小さい方がよい（時間など） */
  lowerWins?: boolean;
  /** 点の単位（「点」「秒」など） */
  unit: string;
  /** 自動で遊ぶときの点（テスト用。rand はシードから。round はラウンド） */
  cpuScore(rand: () => number, round: number, settings?: ChallengeOptions): number;
  /** 点の見せ方（任意。たとえば時間を小数1けたで） */
  format?(value: number): string;
  /** true なら、遊んでいる間も中身の上に、これまでのラウンドのみんなの点の表を出す（任意） */
  history?: boolean;
  /**
   * true なら、挑戦の途中の点を、みんなの札にその場で出す（任意。Play が onProgress で知らせる）。
   * 先に終わった人の点も、みんなが終わる前に見える
   */
  liveScore?: boolean;
  /** ゲームの準備で選ぶ設定（任意。難しさなど）。選んだ値は Play の settings に渡る */
  settings?: ChallengeSetting[];
}

/** ラウンドごとの課題の種（どの画面でも同じ課題になる） */
const seedOfRound = (seed: number, round: number): number => mixSeed(seed, 1000 + round);
/** そのラウンドの課題の種（今のラウンドまで） */
export const roundSeed = (s: ChallengeState, round = s.round): number => s.roundSeeds[round] ?? 0;

export const totalsOf = (s: ChallengeState): number[] =>
  Array.from({ length: s.players }, (_, p) => s.scores.reduce((a, row) => a + (row[p] ?? 0), 0));

export const challengeOver = (s: ChallengeState): boolean => s.round >= s.rounds;

/** 選んだ値をそろえる（選んでいないものや、知らない値は、はじめの設定にする） */
export const settingsOf = (settings: ChallengeSetting[], picked: ChallengeOptions | null | undefined): ChallengeOptions =>
  Object.fromEntries(settings.map((x) => [x.key, x.choices.find((c) => c.value === picked?.[x.key])?.value ?? x.initial]));

export function challengeRules(spec: ChallengeSpec): GameRules<ChallengeState, ChallengeAction, ChallengeOptions> & { spec: ChallengeSpec } {
  const fmt = spec.format ?? ((v: number) => String(v));
  return {
    spec,
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: spec.category,
    howToPlay: [...spec.howToPlay, `${spec.rounds === 1 ? "" : `${spec.rounds}回チャレンジして、合計で`}${spec.lowerWins ? "一番少ない" : "一番多い"}人の勝ち。みんな同じ課題に、同時に挑みます。`],
    ...partyRules(spec.solo ? 1 : 2),
    cpuAction: (s, _p, seed) => ({ type: "score", value: clamp(spec.cpuScore(seededRandom(seed), s.round, s.settings), spec) }),
    defaultOptions: settingsOf(spec.settings ?? [], {}),
    createInitialState: (o, seed, players, names) => {
      const base = partyBase(players, names, spec.solo ? 1 : 2);
      const state: ChallengeState = { ...base, seed, rounds: spec.rounds, round: 0, roundSeeds: [seedOfRound(seed, 0)], scores: Array.from({ length: spec.rounds }, () => Array(base.players).fill(null)) };
      // 知らない値が送られてきたら、はじめの設定にする
      if (spec.settings) state.settings = settingsOf(spec.settings, o);
      return state;
    },
    applyAction: (s, a, player) => {
      if (challengeOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
      if (a?.type !== "score" || typeof a.value !== "number" || !Number.isFinite(a.value)) return { ok: false, reason: "その操作はできません" };
      if (s.scores[s.round][player] !== null) return { ok: false, reason: "このラウンドはもう送りました" };
      const scores = s.scores.map((row, r) => (r === s.round ? row.map((x, p) => (p === player ? clamp(a.value, spec) : x)) : row));
      const done = scores[s.round].every((x) => x !== null);
      const shot = cleanShot(a.shot);
      const round = done ? s.round + 1 : s.round;
      const roundSeeds = round < s.rounds && round >= s.roundSeeds.length ? [...s.roundSeeds, seedOfRound(s.seed, round)] : s.roundSeeds;
      const next = { ...s, scores, round, roundSeeds };
      if (shot !== null || s.shots) {
        const shots = s.shots ?? s.scores.map((row) => row.map(() => null));
        next.shots = shots.map((row, r) => (r === s.round ? row.map((x, p) => (p === player ? shot : x)) : row));
      }
      return { ok: true, state: next };
    },
    getTurn: () => -1,
    getActors: (s) => (challengeOver(s) ? [] : s.scores[s.round].map((x, p) => (x === null ? p : -1)).filter((p) => p >= 0)),
    view: (s) => hideSeed(s),
    getResult: (s): GameResult | null =>
      challengeOver(s) ? rankResult(totalsOf(s).map(round2), (i) => labelOf(s.names, i), spec.unit, spec.rounds === 1 ? "1回勝負" : `${spec.rounds}回の合計`, spec.lowerWins, fmt) : null,
  };
}

const round2 = (v: number) => Math.round(v * 100) / 100;

function clamp(v: number, spec: ChallengeSpec): number {
  return round2(Math.max(spec.min, Math.min(spec.max, v)));
}

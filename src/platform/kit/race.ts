/**
 * 「早い者勝ち」型のゲームの共通のルール（絵合わせかるたと同じしくみ）。
 * みんなの画面に同じ「できごと」（問題・もぐら・めくったカードなど。できごとごとの種 eventSeed と番号で決まる）が出て、
 * それぞれのスマホで「出てから答えるまでの時間」（ms）をはかって送る。通信の遅れは勝ち負けに入らない。
 * 一番早く正しく答えた人に1点。間違えた人は penalty 点へる。答えない（パス）は0点。
 * みんなが答えるかパスすると、次のできごとへ。時間切れや、もう勝てない（だれかがもっと早く正しく答えた）ときは画面がパスを送る。
 * ほかの人の答えと時間は、そのできごとが決まるまで隠す（view）。画面には、今までで一番早い正しい答えの時間（best）だけが届く
 * 正しい答えがないできごと（たたいてはいけないカードなど）もある：そのときはみんなパスが正解
 */
import { mixSeed, seededRandom } from "../random";
import { rankResult } from "../ranking";
import type { GameCategory, GameRules } from "../types";
import { HIDDEN, hideSeed } from "./hide";
import { COUNTDOWN_MS } from "./timing";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "./party";

export interface RaceTap {
  /** 答え（ゲームごとの番号。null はパス） */
  answer: number | null;
  ms: number;
}
export interface RaceState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 今のできごと（0 から。events で終わり） */
  event: number;
  /** 今のできごとの種（eventSeed(seed, event)。画面はこれで今のできごとを出す。この先のできごとはわからない） */
  eventSeed: number;
  events: number;
  taps: (RaceTap | null)[];
  /** 今のできごとで、今までで一番早い正しい答えの時間（ms。まだなければ null）。画面は「もう勝てない」をこれで知る */
  best: number | null;
  points: number[];
  /** 前のできごとの結果（画面で見せる） */
  last: { event: number; eventSeed: number; winner: number | null; ms: number | null; wrong: number[]; answers: (number | null)[] } | null;
}
export type RaceAction = { type: "tap"; answer: number | null; ms: number };

export interface RaceSpec {
  id: string;
  name: string;
  description: string;
  category: GameCategory;
  howToPlay: string[];
  events: number;
  /** 1回の時間（ms）。これをすぎたらパス */
  timeoutMs: number;
  /** 間違えたときにへる点（はじめは 1） */
  penalty?: number;
  /** 答えの番号の範囲（0〜answers−1） */
  answers: number;
  /** 正しい答えか（できごとの種 eventSeed と、できごとの番号で決まる） */
  judge(eventSeed: number, event: number, answer: number): boolean;
  /** 自動で遊ぶときの答え（テスト用） */
  cpuAnswer(eventSeed: number, event: number, rand: () => number): number | null;
}

/** 結果を見せる時間（ms）。そのあと次のできごとが出る */
export const RACE_REVEAL_MS = 1500;

export const eventSeed = (seed: number, event: number) => mixSeed(seed, 2000 + event);
export const raceOver = (s: RaceState) => s.event >= s.events;

export function raceRules(spec: RaceSpec): GameRules<RaceState, RaceAction, Record<string, never>> & { spec: RaceSpec } {
  const penalty = spec.penalty ?? 1;
  return {
    spec,
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: spec.category,
    howToPlay: [
      ...spec.howToPlay,
      `${spec.events}回やって、点の多い人の勝ち。早さは、それぞれのスマホで「出てから押すまでの時間」で比べます（通信の速さで不公平になりません）。`,
      PARTY_HOWTO,
    ],
    ...partyRules(),
    defaultOptions: {},
    createInitialState: (_o, seed, players, names) => {
      const base = partyBase(players, names);
      return { ...base, seed, event: 0, eventSeed: eventSeed(seed, 0), events: spec.events, taps: Array(base.players).fill(null), best: null, points: Array(base.players).fill(0), last: null };
    },
    applyAction: (s, a, player) => {
      if (raceOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
      if (a?.type !== "tap" || typeof a.ms !== "number" || !Number.isFinite(a.ms)) return { ok: false, reason: "その操作はできません" };
      if (a.answer !== null && !(Number.isInteger(a.answer) && a.answer >= 0 && a.answer < spec.answers)) return { ok: false, reason: "その答えはありません" };
      if (s.taps[player] !== null) return { ok: false, reason: "この回はもう答えました" };
      const tap: RaceTap = { answer: a.answer, ms: Math.round(Math.max(0, Math.min(spec.timeoutMs, a.ms))) };
      const taps = s.taps.map((t, p) => (p === player ? tap : t));
      const right = tap.answer !== null && spec.judge(s.eventSeed, s.event, tap.answer);
      const best = right && (s.best === null || tap.ms < s.best) ? tap.ms : s.best;
      if (taps.some((t) => t === null)) return { ok: true, state: { ...s, taps, best } };
      return { ok: true, state: resolve(s, taps as RaceTap[]) };
    },
    getTurn: () => -1,
    getActors: (s) => (raceOver(s) ? [] : s.taps.flatMap((t, p) => (t === null ? [p] : []))),
    // 時間をはかるのは、できごとが出てから（始めは 3・2・1 のあと、次からは前の結果を見せたあと。RaceBoard と同じ）
    clock: (s) =>
      raceOver(s)
        ? null
        : {
            key: `e${s.event}`,
            delayMs: s.event === 0 && s.taps.every((t) => t === null) ? COUNTDOWN_MS : s.last && s.last.event === s.event - 1 ? RACE_REVEAL_MS : 0,
          },
    cpuAction: (s, _p, seed) => {
      const rand = seededRandom(seed);
      const answer = spec.cpuAnswer(s.eventSeed, s.event, rand);
      return { type: "tap", answer, ms: answer === null ? spec.timeoutMs : Math.round(Math.min(spec.timeoutMs, 350 + rand() * spec.timeoutMs * 0.6)) };
    },
    // ほかの人の答えと時間は、そのできごとが決まるまで隠す（答えたことだけわかる）
    view: (s, seat) => ({ ...hideSeed(s), taps: s.taps.map((t, p) => (t && p !== seat ? { answer: HIDDEN, ms: HIDDEN } : t)) }),
    getResult: (s) => (raceOver(s) ? rankResult(s.points, (i) => labelOf(s.names, i), "点", `${spec.events}回の合計`) : null),
  };

  /** みんなが答えた：一番早く正しく答えた人に1点（同じ時間ならシードで決める）。間違えた人は penalty 点へる */
  function resolve(s: RaceState, taps: RaceTap[]): RaceState {
    const right = taps.flatMap((t, p) => (t.answer !== null && spec.judge(s.eventSeed, s.event, t.answer) ? [{ p, ms: t.ms }] : []));
    const best = right.length ? Math.min(...right.map((x) => x.ms)) : null;
    const tied = right.filter((x) => x.ms === best);
    const winner = tied.length ? tied[Math.floor(seededRandom(mixSeed(s.seed, 900 + s.event))() * tied.length)].p : null;
    const wrong = taps.flatMap((t, p) => (t.answer !== null && !spec.judge(s.eventSeed, s.event, t.answer) ? [p] : []));
    return {
      ...s,
      event: s.event + 1,
      eventSeed: eventSeed(s.seed, s.event + 1),
      taps: Array(s.players).fill(null),
      best: null,
      points: s.points.map((v, p) => v + (p === winner ? 1 : 0) - (wrong.includes(p) ? penalty : 0)),
      last: { event: s.event, eventSeed: s.eventSeed, winner, ms: winner === null ? null : best, wrong, answers: taps.map((t) => t.answer) },
    };
  }
}

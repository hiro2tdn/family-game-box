import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { HIDDEN, hideSeed } from "../../platform/kit/hide";
import { COUNTDOWN_MS } from "../../platform/kit/timing";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * 椅子取りゲーム：音楽が止まったら、空いている椅子をタップして座る。椅子は残っている人より1つ少ない。
 * それぞれのスマホで「止まってから押すまでの時間」（ms）を比べ、早い人から座る。もう座られた椅子を押した人と、押さなかった人はアウト。
 * 最後まで残った人の勝ち。音楽が止まる時間は回ごとにシードで決まる（みんな同じ）
 */
/** 前の回の結果を見せる時間（ms）。そのあと音楽が流れる */
export const REVEAL_MS = 2800;
/** 止まってから押せる時間（ms） */
export const SIT_MS = 3000;
export const MIN_PLAYERS = 3;

export interface IsutoriState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  round: number;
  /** 今の回の、音楽が止まるまで（ms） */
  stopMs: number;
  /** アウトになった回（まだなら -1） */
  outAt: number[];
  /**
   * 今の回の席ごとの選んだ椅子（まだなら null、押さなかったら chair が null。状態は JSON で送るので undefined は使わない）。
   * ほかの人の選んだ椅子は、回が終わるまで隠す（chair は -1、ms は 0）
   */
  picks: ({ chair: number | null; ms: number } | null)[];
  last: { round: number; chairs: number; sat: (number | null)[]; outs: number[] } | null;
}
export type IsutoriAction = { type: "sit"; chair: number | null; ms: number };

export const aliveOf = (s: IsutoriState) => s.outAt.flatMap((o, p) => (o < 0 ? [p] : []));
export const chairsOf = (s: IsutoriState) => aliveOf(s).length - 1;
export const isOver = (s: IsutoriState) => aliveOf(s).length <= 1;
/** 音楽が止まるまで（ms）：3〜8秒 */
export const stopMsOf = (seed: number, round: number) => Math.round(3000 + seededRandom(mixSeed(seed, 500 + round))() * 5000);

export const rules = defineRules<IsutoriState, IsutoriAction, Record<string, never>>({
  id: "isutori",
  name: "椅子取りゲーム",
  category: "action",
  description: "音楽が止まったら、空いている椅子をすばやくタップ。座れなかった人はアウト",
  howToPlay: [
    "音楽が流れているあいだは待ちます。止まったら椅子が出るので、すばやくタップして座ります。椅子は残っている人より1つ少ないです。",
    `早く押した人から座ります。もう座られた椅子を押した人と、${SIT_MS / 1000}秒のうちに押さなかった人はアウト。`,
    "最後まで残った人の勝ち。早さは、それぞれのスマホで「止まってから押すまでの時間」で比べます。",
    PARTY_HOWTO,
  ],
  ...partyRules(MIN_PLAYERS, 4),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, MIN_PLAYERS, 4);
    return { ...base, seed, round: 0, stopMs: stopMsOf(seed, 0), outAt: Array(base.players).fill(-1), picks: Array(base.players).fill(null), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.outAt[player] >= 0) return { ok: false, reason: "もうアウトです" };
    if (s.picks[player] !== null) return { ok: false, reason: "この回はもう押しました" };
    const chairs = chairsOf(s);
    if (a?.type !== "sit" || typeof a.ms !== "number" || !Number.isFinite(a.ms)) return { ok: false, reason: "その操作はできません" };
    if (a.chair !== null && !(Number.isInteger(a.chair) && a.chair >= 0 && a.chair < chairs)) return { ok: false, reason: "その椅子はありません" };
    const pick = { chair: a.chair, ms: Math.round(Math.max(0, Math.min(SIT_MS, a.ms))) };
    const picks = s.picks.map((v, p) => (p === player ? pick : v));
    if (aliveOf(s).some((p) => picks[p] === null)) return { ok: true, state: { ...s, picks } };
    // みんな押した：早い順に座る（同じ時間はシードで）
    const tie = seededRandom(mixSeed(s.seed, 700 + s.round));
    const keys = picks.map(() => tie());
    const order = aliveOf(s).sort((x, y) => picks[x]!.ms - picks[y]!.ms || keys[x] - keys[y]);
    const sat: (number | null)[] = Array(chairs).fill(null);
    const outs: number[] = [];
    for (const p of order) {
      const c = picks[p]!.chair;
      if (c !== null && sat[c] === null) sat[c] = p;
      else outs.push(p);
    }
    return {
      ok: true,
      state: {
        ...s,
        round: s.round + 1,
        stopMs: stopMsOf(s.seed, s.round + 1),
        outAt: s.outAt.map((o, p) => (outs.includes(p) ? s.round : o)),
        picks: Array(s.players).fill(null),
        last: { round: s.round, chairs, sat, outs: outs.sort((x, y) => x - y) },
      },
    };
  },
  view: (s, seat) => ({ ...hideSeed(s), picks: s.picks.map((v, p) => (v === null || p === seat ? v : { chair: HIDDEN, ms: 0 })) }),
  getTurn: () => -1,
  // 時間をはかるのは、音楽が止まってから（始めは 3・2・1 のあと、次からは前の回の結果を見せたあと、音楽が stopMs 流れてから。Board と同じ）
  clock: (s) =>
    isOver(s)
      ? null
      : { key: `r${s.round}`, delayMs: (s.round === 0 && s.picks.every((v) => v === null) ? COUNTDOWN_MS : 0) + (s.last ? REVEAL_MS : 0) + s.stopMs },
  getActors: (s) => (isOver(s) ? [] : aliveOf(s).filter((p) => s.picks[p] === null)),
  // 残った順：アウトになった回が遅いほど上。最後まで残った人が一番
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          s.outAt.map((o) => (o < 0 ? 99 : o)),
          (i) => labelOf(s.names, i),
          "",
          "残った順",
          false,
          (v) => (v === 99 ? "最後まで残った" : `${v + 1}回目でアウト`),
        )
      : null,
  // CPU（テスト用）：ばらばらの椅子を、ばらばらの早さで
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    return { type: "sit", chair: rand() < 0.05 ? null : Math.floor(rand() * chairsOf(s)), ms: Math.round(200 + rand() * 1500) };
  },
});

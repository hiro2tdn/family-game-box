import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { hideSeed } from "../../platform/kit/hide";
import { COUNTDOWN_MS } from "../../platform/kit/timing";

/**
 * たけのこニョッキ：合図のあと、好きなときに「ニョッキ！」を押す（1回だけ）。押した順に 1ニョッキ、2ニョッキ…
 * ほかの人と同時（GAP_MS 以内）に押した人たちと、最後まで押さなかった人が負け（1回の負けが1つ）。
 * 早さは、それぞれのスマホで「合図から押すまでの時間」（ms）で比べる（通信の遅れで不公平にならない）
 */
export const GAP_MS = 400;
/** 前の回の結果を見せる時間（ms） */
export const REVEAL_MS = 2600;
/** 「たけのこたけのこ」の合図の時間（ms）。そのあと押せる */
export const CHANT_MS = 1800;
/** 1回の時間（ms）。押さないまま過ぎたら「押さなかった」 */
export const ROUND_MS = 10000;
export const roundsOf = (players: number) => (players === 2 ? 5 : 6);

export interface TakenokoState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  round: number;
  rounds: number;
  /**
   * 席ごとの今の回の操作（押した時間 ms。まだなら null、押さなかったら NOT_PRESSED。
   * 状態は JSON で送るので undefined は使わない）
   */
  presses: (number | null)[];
  losses: number[];
  last: { round: number; order: { seat: number; ms: number }[]; together: number[]; late: number[] } | null;
}
export type TakenokoAction = { type: "nyokki"; ms: number | null };

export const isOver = (s: TakenokoState) => s.round >= s.rounds;
/** presses の「押さなかった」 */
export const NOT_PRESSED = -1;
/** 押した（時間がある）か */
export const pressedAt = (v: number | null): v is number => typeof v === "number" && v >= 0;

/** 押した順（ms の小さい順。同じならシードで） */
export function orderOf(presses: readonly (number | null)[], seed: number): { seat: number; ms: number }[] {
  const tie = seededRandom(seed);
  const keys = presses.map(() => tie());
  return presses
    .flatMap((ms, seat) => (pressedAt(ms) ? [{ seat, ms }] : []))
    .sort((a, b) => a.ms - b.ms || keys[a.seat] - keys[b.seat]);
}

/** 同時に押した人たち（となりあう順で GAP_MS 以内） */
export function togetherOf(order: readonly { seat: number; ms: number }[]): number[] {
  const out = new Set<number>();
  for (let i = 1; i < order.length; i++)
    if (order[i].ms - order[i - 1].ms < GAP_MS) {
      out.add(order[i].seat);
      out.add(order[i - 1].seat);
    }
  return [...out].sort((a, b) => a - b);
}

export const rules = defineRules<TakenokoState, TakenokoAction, Record<string, never>>({
  id: "takenoko",
  name: "たけのこニョッキ",
  category: "action",
  description: "好きなときに「ニョッキ！」。ほかの人と同時に押すか、最後まで残ったら負け",
  howToPlay: [
    "「たけのこたけのこニョッキッキ！」の合図のあと、好きなときに「ニョッキ！」を1回押します。押した順に 1ニョッキ、2ニョッキ…と伸びます。",
    `ほかの人と同時に押したら（${GAP_MS / 1000}秒以内）、その人たちの負け。最後まで押さずに残った人も負けです。`,
    "負けた回数が少ない人の勝ち。早さは、それぞれのスマホで「合図から押すまでの時間」で比べます。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, round: 0, rounds: roundsOf(base.players), presses: Array(base.players).fill(null), losses: Array(base.players).fill(0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.presses[player] !== null) return { ok: false, reason: "この回はもう押しました" };
    if (a?.type !== "nyokki" || !(a.ms === null || (typeof a.ms === "number" && Number.isFinite(a.ms)))) return { ok: false, reason: "その操作はできません" };
    const ms = a.ms === null ? NOT_PRESSED : Math.round(Math.max(0, Math.min(ROUND_MS, a.ms)));
    let presses = s.presses.map((v, p) => (p === player ? ms : v));
    // 残りが1人になったら、その人は「最後まで残った」
    const waiting = presses.flatMap((v, p) => (v === null ? [p] : []));
    const pressed = presses.filter(pressedAt).length;
    if (waiting.length === 1 && pressed === s.players - 1) presses = presses.map((v) => (v === null ? NOT_PRESSED : v));
    if (presses.some((v) => v === null)) return { ok: true, state: { ...s, presses } };
    const order = orderOf(presses, mixSeed(s.seed, 300 + s.round));
    const together = togetherOf(order);
    const late = presses.flatMap((v, p) => (v === NOT_PRESSED ? [p] : []));
    return {
      ok: true,
      state: {
        ...s,
        round: s.round + 1,
        presses: Array(s.players).fill(null),
        losses: s.losses.map((n, p) => n + (together.includes(p) || late.includes(p) ? 1 : 0)),
        last: { round: s.round, order, together, late },
      },
    };
  },
  getTurn: () => -1,
  // 時間をはかるのは、合図のあと（始めは 3・2・1 のあと、次からは前の回の結果を見せたあと。Board と同じ）
  clock: (s) =>
    isOver(s)
      ? null
      : { key: `r${s.round}`, delayMs: (s.round === 0 && s.presses.every((v) => v === null) ? COUNTDOWN_MS : 0) + (s.last ? REVEAL_MS : 0) + CHANT_MS },
  getActors: (s) => (isOver(s) ? [] : s.presses.flatMap((v, p) => (v === null ? [p] : []))),
  view: hideSeed,
  getResult: (s) => (isOver(s) ? rankResult(s.losses, (i) => labelOf(s.names, i), "回", "負けた回数が少ない", true) : null),
  // CPU（テスト用）：ばらばらの時間に押す（ときどき押さない）
  cpuAction: (_s, _p, seed) => {
    const rand = seededRandom(seed);
    return { type: "nyokki", ms: rand() < 0.1 ? null : Math.round(300 + rand() * 7000) };
  },
});

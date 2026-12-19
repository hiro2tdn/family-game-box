import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { hideSeed } from "../../platform/kit/hide";

/**
 * 綱引き：「引っぱる！」を連打して綱を引く。印が自分の側の線（GOAL）まで来たら勝ち。
 * 2人は1対1を3回、3人は1対1の総当たり（1人は見る）、4人は2対2で組み合わせを変えて3回。勝った回数が多い人の勝ち。
 * 引いた数の合計が増えるほど線が真ん中へ寄るので、引き合いが続いても必ず決着がつく。
 * 連打はそれぞれの画面で数えて、少しずつ（PULL_MS ごとに）まとめて送る。綱の位置は記録の順に足した結果で決まる
 */
export const GOAL = 30;
/** 1回に送れる一番多い数（PULL_MS あたり） */
export const MAX_N = 8;
export const PULL_MS = 250;
/** 線は引いた数の合計 PULLS_PER_STEP ごとに1つ真ん中へ寄る（MIN_GOAL まで）。同じ強さで引き合っても必ず決着がつく */
export const PULLS_PER_STEP = 12;
export const MIN_GOAL = 8;

export type Team = number[];
export function matchesOf(players: number): [Team, Team][] {
  if (players === 2)
    return [
      [[0], [1]],
      [[1], [0]],
      [[0], [1]],
    ];
  if (players === 3)
    return [
      [[0], [1]],
      [[1], [2]],
      [[2], [0]],
    ];
  return [
    [
      [0, 1],
      [2, 3],
    ],
    [
      [0, 2],
      [1, 3],
    ],
    [
      [0, 3],
      [1, 2],
    ],
  ];
}

export interface TsunaState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  match: number;
  /** 綱の印の位置（左のチームの側がマイナス） */
  pos: number;
  /** この回に引いた数の合計（両チーム） */
  pulled: number;
  wins: number[];
  last: { match: number; winner: 0 | 1; goal: number } | null;
}
export type TsunaAction = { type: "pull"; match: number; n: number };

export const isOver = (s: TsunaState) => s.match >= matchesOf(s.players).length;
/** 今の線の位置（真ん中からの距離） */
export const goalOf = (s: { pulled: number }) => Math.max(MIN_GOAL, GOAL - Math.floor(s.pulled / PULLS_PER_STEP));
export const teamsOf = (s: TsunaState) => matchesOf(s.players)[Math.min(s.match, matchesOf(s.players).length - 1)];
/** その席のチーム（0 左・1 右。出ていなければ -1） */
export const sideOf = (s: TsunaState, seat: number) => teamsOf(s).findIndex((t) => t.includes(seat));

export const rules = defineRules<TsunaState, TsunaAction, Record<string, never>>({
  id: "tsunahiki",
  name: "綱引き",
  category: "action",
  description: "「引っぱる！」を連打して綱を引き合う。印を自分の側の線まで引いたら勝ち",
  howToPlay: [
    "「引っぱる！」をどんどん押して綱を引きます。綱の印が自分の側の線まで来たら勝ち。",
    "引き合いが続くと、左右の線が少しずつ真ん中に寄ってきます。",
    "2人は1対1を3回、3人は1対1の総当たり（そのあいだ1人は見る番）、4人は2対2で組み合わせを変えて3回やります。",
    "勝った回数が多い人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, match: 0, pos: 0, pulled: 0, wins: Array(base.players).fill(0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    const side = sideOf(s, player);
    if (side < 0) return { ok: false, reason: "この回は見る番です" };
    if (a?.type !== "pull" || a.match !== s.match || !Number.isInteger(a.n) || a.n < 1 || a.n > MAX_N) return { ok: false, reason: "その操作はできません" };
    const pos = s.pos + (side === 0 ? -a.n : a.n);
    const pulled = s.pulled + a.n;
    const goal = goalOf({ pulled });
    if (Math.abs(pos) < goal) return { ok: true, state: { ...s, pos, pulled } };
    const winner: 0 | 1 = pos < 0 ? 0 : 1;
    const team = teamsOf(s)[winner];
    return {
      ok: true,
      state: { ...s, match: s.match + 1, pos: 0, pulled: 0, wins: s.wins.map((w, p) => w + (team.includes(p) ? 1 : 0)), last: { match: s.match, winner, goal } },
    };
  },
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : teamsOf(s).flat()),
  view: hideSeed,
  getResult: (s) => (isOver(s) ? rankResult(s.wins, (i) => labelOf(s.names, i), "勝", "勝った回数") : null),
  // CPU（テスト用）：ばらばらの強さで引く
  cpuAction: (s, _p, seed) => ({ type: "pull", match: s.match, n: 1 + Math.floor(seededRandom(seed)() * MAX_N) }),
});

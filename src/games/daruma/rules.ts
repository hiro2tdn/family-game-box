import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * だるまさんがころんだ：1人がおに、ほかの人は下から近づく。おには交代（全員が1回ずつ）。
 * - 近づく人：「進む」を押している間だけ進む（画面が少しずつ step を送る）
 * - おに：「だるまさんがころんだ！」を押すとふりむきはじめ（turning）、少しして見る（look）。見ている間に届いた step の人は
 *   動いたので見つかり、スタートに戻る（おにに1点）。おには「前を向く」で後ろを向く（away）
 * - おにに一番に届いた人に GOAL_POINTS 点。そこでその回はおしまい
 * ふりむきはじめから見るまでの少しの間（turning）は、まだ進んでも見つからない（通信の遅れの分の猶予）
 */
export const GOAL = 100;
/** 1回の step で進める一番多い量 */
export const STEP_MAX = 5;
/** 届いた人の点 */
export const GOAL_POINTS = 3;
/** ふりむきはじめてから、見るまで（ミリ秒。おにの画面が look を送る） */
export const TURNING_MS = 600;
/** 見ている時間の上限（ミリ秒。過ぎたら、おにの画面が前を向く） */
export const LOOK_MAX_MS = 3000;
/** 前を向いてから、次にふりむけるまで（ミリ秒） */
export const AWAY_MIN_MS = 1200;

export type Face = "away" | "turning" | "look";
export interface DarumaState extends PartyBase {
  /** 今の回（0 から）。おには round の席 */
  round: number;
  face: Face;
  /** 席ごとの進んだところ（おにの席は使わない） */
  pos: number[];
  points: number[];
  /** 今見ている間に見つかった席（同じ人は1回だけ数える） */
  caught: number[];
  /** 直前のできごと */
  last: { kind: "caught" | "goal"; seat: number } | null;
}
export type DarumaAction = { type: "step"; to: number } | { type: "stay" } | { type: "turn" } | { type: "look" } | { type: "back" };

export const roundCount = (players: number) => players;
export const isOver = (s: DarumaState) => s.round >= roundCount(s.players);
export const oniOf = (s: DarumaState) => s.round % s.players;

export const rules = defineRules<DarumaState, DarumaAction, Record<string, never>>({
  id: "daruma",
  name: "だるまさんがころんだ",
  description: "1人がおに。ほかの人はおにが後ろを向いている間に近づき、ふりむいたらぴたっと止まる。おには交代",
  category: "classic",
  howToPlay: [
    "1人がおにで、ほかの人は下から近づきます。おには1回ずつ交代します。",
    "近づく人：「進む」を押している間だけ進みます。「ころんだ！」が出たら、すぐ指をはなしてね。おにが見ているときに進んだら、見つかってスタートに戻ります。",
    "おに：好きなときに「だるまさんがころんだ！」を押すと、ふりむきます。見つけた人の数だけ点。「前を向く」でまた後ろを向きます。",
    `一番におにに届いた人に${GOAL_POINTS}点。そこでその回はおしまい。全員がおにをやって、点が多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, round: 0, face: "away", pos: Array(base.players).fill(0), points: Array(base.players).fill(0), caught: [], last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    const oni = oniOf(s);
    if (a?.type === "stay") return { ok: true, state: s };
    if (player === oni) {
      if (a?.type === "turn" && s.face === "away") return { ok: true, state: { ...s, face: "turning", last: null } };
      if (a?.type === "look" && s.face === "turning") return { ok: true, state: { ...s, face: "look" } };
      if (a?.type === "back" && s.face === "look") return { ok: true, state: { ...s, face: "away", caught: [] } };
      return { ok: false, reason: "その操作はできません" };
    }
    if (a?.type !== "step" || typeof a.to !== "number" || !Number.isFinite(a.to)) return { ok: false, reason: "その操作はできません" };
    if (s.face === "look") {
      // 見ているときに動いた：見つかってスタートへ。おにに1点（同じ見ている間は1回だけ）
      if (s.caught.includes(player)) return { ok: true, state: s };
      return {
        ok: true,
        state: {
          ...s,
          pos: s.pos.map((p, i) => (i === player ? 0 : p)),
          points: s.points.map((v, i) => (i === oni ? v + 1 : v)),
          caught: [...s.caught, player],
          last: { kind: "caught", seat: player },
        },
      };
    }
    const to = Math.max(s.pos[player], Math.min(GOAL, s.pos[player] + STEP_MAX, Math.round(a.to * 10) / 10));
    if (to < GOAL) return { ok: true, state: { ...s, pos: s.pos.map((p, i) => (i === player ? to : p)) } };
    // 届いた：点をもらって、次の回へ（次の人がおに）
    return {
      ok: true,
      state: {
        ...s,
        round: s.round + 1,
        face: "away",
        pos: Array(s.players).fill(0),
        caught: [],
        points: s.points.map((v, i) => (i === player ? v + GOAL_POINTS : v)),
        last: { kind: "goal", seat: player },
      },
    };
  },
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : Array.from({ length: s.players }, (_, i) => i)),
  quietAction: (a) => a?.type === "step" || a?.type === "stay",
  getResult: (s) => (isOver(s) ? rankResult(s.points, (i) => labelOf(s.names, i), "点", "点の合計") : null),
  // CPU（テスト用）：おには、ときどきふりむく。近づく人は、見られていないときに進む
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (p === oniOf(s)) {
      if (s.face === "away") return rand() < 0.2 ? { type: "turn" } : { type: "stay" };
      if (s.face === "turning") return { type: "look" };
      return rand() < 0.5 ? { type: "back" } : { type: "stay" };
    }
    if (s.face === "look") return rand() < 0.1 ? { type: "step", to: s.pos[p] + 1 } : { type: "stay" };
    return { type: "step", to: s.pos[p] + STEP_MAX };
  },
});

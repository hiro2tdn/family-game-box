import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * カーリング：順番に石を滑らせて、奥の丸（ハウス）の真ん中に近づける。ほかの人の石にぶつけて、はじき出せる。
 * 1エンドで全員が決まった数の石を投げたら点を数える：一番真ん中に近い石の人が、ほかの人の一番近い石より内側にある自分の石の数だけ点。
 * 決まった数のエンドの合計点が多い人の勝ち。
 * 石の動きは決まった計算（足し算・かけ算・割り算・平方根だけ。三角関数は使わない）なので、どの画面でも同じになる
 */
/** シートの幅・長さ（y は投げる側が 0、奥が大きい） */
export const SHEET_W = 100;
export const BACK = 292;
export const HOG = 150;
export const START = { x: 50, y: 10 };
export const HOUSE = { x: 50, y: 248 };
/** ハウスの丸の半径（外から） */
export const RINGS = [30, 20, 10, 4];
export const STONE_R = 4.5;
/** 止まる強さ（速さが毎秒これだけ落ちる） */
export const DEC = 40;
/** ねらう向き（横の傾き）の幅 */
export const MAX_DX = 0.12;
/** 1歩の時間（秒） */
export const DT = 1 / 240;

export interface Stone {
  x: number;
  y: number;
  seat: number;
}
export interface Throw {
  /** 横の傾き（-MAX_DX〜MAX_DX） */
  dx: number;
  /** 強さ（0〜1） */
  power: number;
}
export interface CurlingState extends PartyBase {
  turn: number;
  /** 今のエンド（0 から） */
  end: number;
  /** このエンドで投げた数 */
  thrown: number;
  stones: Stone[];
  scores: number[];
  /** 直前の1投（動きを見せるため。投げる前の石と、投げ方。エンドが終わったら、そのエンドの点も） */
  last: { seat: number; before: Stone[]; shot: Throw; endScore: { seat: number; points: number } | null } | null;
}
export type CurlingAction = { type: "throw"; dx: number; power: number };

/** エンドの数と、1エンドに1人が投げる石の数（2人は2エンド3個ずつ、3〜4人は人数分のエンドで2個ずつ） */
export const endsOf = (players: number) => (players === 2 ? 2 : players);
export const stonesEach = (players: number) => (players === 2 ? 3 : 2);
export const isOver = (s: CurlingState) => s.end >= endsOf(s.players);
/** そのエンドの k 投目を投げる席（エンドごとに始める人がずれる） */
export const throwerOf = (players: number, end: number, k: number) => (end + k) % players;

/** 強さから、はじめの速さ（強さ 0 で 150、1 で 330 だけ進む） */
export const speedOf = (power: number) => Math.sqrt(2 * DEC * (150 + power * 180));

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  seat: number;
  out: boolean;
}

/**
 * 1投の動き：投げる前の石 before に、投げた石を足して、全部止まるまで動かす。止まった石（外に出た石は除く）を返す。
 * onFrame は、だいたい 1/30 秒ごとに石の様子を渡す（画面の動き用）
 */
export function simulate(before: readonly Stone[], seat: number, shot: Throw, onFrame?: (stones: Stone[]) => void): Stone[] {
  const dx = Math.max(-MAX_DX, Math.min(MAX_DX, shot.dx));
  const len = Math.sqrt(dx * dx + 1);
  const v = speedOf(Math.max(0, Math.min(1, shot.power)));
  const bodies: Body[] = [...before.map((s) => ({ ...s, vx: 0, vy: 0, out: false })), { x: START.x, y: START.y, vx: (v * dx) / len, vy: v / len, seat, out: false }];
  const moving = () => bodies.some((b) => !b.out && (b.vx !== 0 || b.vy !== 0));
  for (let step = 0; step < 240 * 30 && moving(); step++) {
    for (const b of bodies) {
      if (b.out) continue;
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (sp === 0) continue;
      const ns = sp - DEC * DT;
      if (ns <= 0) {
        b.vx = 0;
        b.vy = 0;
        continue;
      }
      b.vx = (b.vx * ns) / sp;
      b.vy = (b.vy * ns) / sp;
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      if (b.x < STONE_R || b.x > SHEET_W - STONE_R || b.y > BACK + STONE_R) b.out = true;
    }
    // ぶつかる：同じ重さの石どうし（少しだけ勢いが減る）
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.out || b.out) continue;
        const nx = b.x - a.x;
        const ny = b.y - a.y;
        const d2 = nx * nx + ny * ny;
        const min = STONE_R * 2;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const ux = nx / d;
        const uy = ny / d;
        const rel = (a.vx - b.vx) * ux + (a.vy - b.vy) * uy;
        if (rel > 0) {
          const k = rel * 0.95;
          a.vx -= k * ux;
          a.vy -= k * uy;
          b.vx += k * ux;
          b.vy += k * uy;
        }
        // 重なりを戻す
        const push = (min - d) / 2;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    if (onFrame && step % 8 === 0) onFrame(bodies.filter((b) => !b.out).map(({ x, y, seat: st }) => ({ x, y, seat: st })));
  }
  // ホッグラインに届かなかった石も外す。位置は 0.01 に丸める（どの画面でも同じになるように）
  return bodies.filter((b) => !b.out && b.y >= HOG).map((b) => ({ x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100, seat: b.seat }));
}

export const distOf = (s: Stone) => Math.sqrt((s.x - HOUSE.x) ** 2 + (s.y - HOUSE.y) ** 2);
/** エンドの点：一番近い石の人が、ほかの人の一番近い石より内側の自分の石の数（ハウスの中の石だけ） */
export function endScoreOf(stones: readonly Stone[]): { seat: number; points: number } | null {
  const inHouse = stones.filter((s) => distOf(s) <= RINGS[0] + STONE_R).sort((a, b) => distOf(a) - distOf(b));
  if (inHouse.length === 0) return null;
  const seat = inHouse[0].seat;
  const rival = inHouse.find((s) => s.seat !== seat);
  const points = inHouse.filter((s) => s.seat === seat && (!rival || distOf(s) < distOf(rival))).length;
  return { seat, points };
}

export const rules = defineRules<CurlingState, CurlingAction, Record<string, never>>({
  id: "curling",
  name: "カーリング",
  description: "順番に石を滑らせて、奥の丸の真ん中に近づける。ほかの人の石をはじき出すのも作戦",
  category: "action",
  howToPlay: [
    "自分の番に、左右に動くやじるしをタップで止めて向きを決め、次に動くゲージを止めて強さを決めると、石が滑ります。",
    "奥の丸（ハウス）の真ん中に近いほどよい石です。ほかの人の石にぶつけて、はじき出すこともできます。手前の線まで届かない石と、外に出た石はなくなります。",
    "全員が石を投げ終わったら点を数えます。一番真ん中に近い石の人が、ほかの人の一番近い石より内側にある自分の石の数だけ点をもらいます。",
    "2人なら2回、3〜4人なら人数分の回（エンド）をやって、合計点が多い人の勝ち。最後に投げられる人が回ごとに替わります。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, turn: throwerOf(base.players, 0, 0), end: 0, thrown: 0, stones: [], scores: Array(base.players).fill(0), last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "throw" || typeof a.dx !== "number" || typeof a.power !== "number" || !Number.isFinite(a.dx) || !Number.isFinite(a.power))
      return { ok: false, reason: "その操作はできません" };
    if (Math.abs(a.dx) > MAX_DX || a.power < 0 || a.power > 1) return { ok: false, reason: "その投げ方はできません" };
    const shot = { dx: Math.round(a.dx * 1000) / 1000, power: Math.round(a.power * 1000) / 1000 };
    const stones = simulate(s.stones, player, shot);
    const thrown = s.thrown + 1;
    if (thrown < s.players * stonesEach(s.players))
      return { ok: true, state: { ...s, stones, thrown, turn: throwerOf(s.players, s.end, thrown), last: { seat: player, before: s.stones, shot, endScore: null } } };
    // エンドの終わり：点を数えて、次のエンドへ
    const endScore = endScoreOf(stones);
    const end = s.end + 1;
    return {
      ok: true,
      state: {
        ...s,
        end,
        thrown: 0,
        stones: [],
        turn: throwerOf(s.players, end, 0),
        scores: s.scores.map((v, i) => (endScore && i === endScore.seat ? v + endScore.points : v)),
        last: { seat: player, before: s.stones, shot, endScore: endScore ?? { seat: -1, points: 0 } },
      },
    };
  }),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", `${endsOf(s.players)}エンドの合計`) : null),
  // CPU：いくつかの投げ方を試して、自分の石が一番よくなるもの（弱いほど手元がずれる）
  cpuAction: (s, p, seed, level) => {
    const rand = seededRandom(seed);
    const value = (stones: Stone[]) => {
      const e = endScoreOf(stones);
      const mine = stones.filter((x) => x.seat === p).map(distOf);
      const best = mine.length ? Math.min(...mine) : 99;
      return (e ? (e.seat === p ? e.points * 10 : -e.points * 10) : 0) - best * 0.1;
    };
    let best: Throw = { dx: 0, power: 0.5 };
    let bestV = -Infinity;
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 6; j++) {
        const shot = { dx: (i / 6 - 0.5) * 0.08, power: 0.42 + j * 0.035 };
        const v = value(simulate(s.stones, p, shot));
        if (v > bestV) [best, bestV] = [shot, v];
      }
    const err = [0.35, 0.18, 0.06][level];
    const dx = Math.max(-MAX_DX, Math.min(MAX_DX, best.dx + (rand() * 2 - 1) * err * 0.05));
    const power = Math.max(0, Math.min(1, best.power + (rand() * 2 - 1) * err * 0.15));
    return { type: "throw", dx: Math.round(dx * 1000) / 1000, power: Math.round(power * 1000) / 1000 };
  },
});

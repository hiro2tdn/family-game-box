import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { hideSeed } from "../../platform/kit/hide";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * 金魚すくい（取り合い）：みんなで同じ池のきんぎょをすくう。先にすくった人のもの（すくわれたきんぎょは、みんなの池から消える）。
 * 赤は1点、黒は3点、金は5点。ポイ（あみ）は POI 回つかうとやぶれる（からぶりや、先に取られたときも1回）。
 * きんぎょの動きは、それぞれの画面の時計で決まる（ゲームが始まってからの時間）。TIME 秒たつか、みんなのポイがやぶれるか、
 * きんぎょがいなくなったら終わり
 */
export const TIME = 40;
export const POI = 10;
export const R = 9;
export const FISH = 14;
export interface Fish {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  w: number;
  p: number;
  /** 0 赤・1 黒・2 金 */
  kind: number;
}
export const POINTS = [1, 3, 5];
export function fishOf(seed: number): Fish[] {
  const rand = seededRandom(seed);
  return Array.from({ length: FISH }, (_, k) => ({
    cx: 20 + rand() * 60,
    cy: 20 + rand() * 80,
    rx: 10 + rand() * 18,
    ry: 8 + rand() * 18,
    w: (0.6 + rand() * 1.1) * (rand() < 0.5 ? 1 : -1) * (k === 0 ? 1.6 : 1),
    p: rand() * 6.28,
    kind: k === 0 ? 2 : k < 4 ? 1 : 0,
  }));
}
/** t 秒のときの位置 */
export const fishAt = (f: Fish, t: number) => ({ x: f.cx + Math.sin(f.w * t + f.p) * f.rx, y: f.cy + Math.sin(f.w * 0.8 * t + f.p * 1.3) * f.ry });

export interface KingyoState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 池のきんぎょ（fishOf。みんな同じ） */
  fish: Fish[];
  /** きんぎょごとの、すくった席（まだなら -1） */
  owner: number[];
  /** 席ごとの、ポイの残り */
  poi: number[];
  /** 直前のすくい（画面で見せる） */
  last: { seat: number; fish: number | null; got: boolean } | null;
}
export type KingyoAction = { type: "scoop"; fish: number | null } | { type: "stop" };

export const pointsOf = (s: KingyoState) => Array.from({ length: s.players }, (_, p) => s.owner.reduce((a, o, i) => a + (o === p ? POINTS[s.fish[i].kind] : 0), 0));
export const isOver = (s: KingyoState) => s.poi.every((n) => n <= 0) || s.owner.every((o) => o >= 0);

export const rules = defineRules<KingyoState, KingyoAction, Record<string, never>>({
  id: "kingyo",
  name: "金魚すくい",
  category: "action",
  description: "みんなで同じ池のきんぎょをすくう。先にすくった人のもの。点の多い人の勝ち",
  howToPlay: [
    "みんなで同じ池のきんぎょをすくいます。きんぎょのいるところをタップすると、すくえます。先にすくった人のものです。",
    `赤は1点、黒は3点、金は5点。ポイ（あみ）は${POI}回つかうとやぶれます（からぶりや、先に取られたときも1回）。`,
    `${TIME}秒たつか、みんなのポイがやぶれるか、きんぎょがいなくなったら終わり。点の多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, fish: fishOf(seed), owner: Array(FISH).fill(-1), poi: Array(base.players).fill(POI), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.poi[player] <= 0) return { ok: false, reason: "ポイがやぶれています" };
    if (a?.type === "stop") return { ok: true, state: { ...s, poi: s.poi.map((n, i) => (i === player ? 0 : n)) } };
    if (a?.type !== "scoop" || !(a.fish === null || (Number.isInteger(a.fish) && a.fish >= 0 && a.fish < FISH))) return { ok: false, reason: "その操作はできません" };
    const got = a.fish !== null && s.owner[a.fish] < 0;
    return {
      ok: true,
      state: {
        ...s,
        owner: got ? s.owner.map((o, i) => (i === a.fish ? player : o)) : s.owner,
        poi: s.poi.map((n, i) => (i === player ? n - 1 : n)),
        last: { seat: player, fish: a.fish, got },
      },
    };
  },
  view: hideSeed,
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : s.poi.flatMap((n, p) => (n > 0 ? [p] : []))),
  getResult: (s) => (isOver(s) ? rankResult(pointsOf(s), (i) => labelOf(s.names, i), "点", "すくったきんぎょ") : null),
  // CPU（テスト用）：まだいるきんぎょを、ときどきすくう
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    const free = s.owner.flatMap((o, i) => (o < 0 ? [i] : []));
    return rand() < 0.6 && free.length ? { type: "scoop", fish: free[Math.floor(rand() * free.length)] } : { type: "scoop", fish: null };
  },
});

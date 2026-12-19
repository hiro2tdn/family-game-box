import { randInt } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { hideSeed } from "../../platform/kit/hide";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * 積み上げタワー：1つのタワーに、順番につみきを積む。つみきは左右に動いていて、タップで落とす。
 * どの段も、その上にのっている全部のつみきの重心が、その段のつみきの上にないと崩れる（ずらして積むと、次の人が苦しくなる）。
 * 崩した人に「崩し」が1つ。タワーを建て直して、次の人から。全部のタワーが終わって、崩しが少ない人の勝ち
 */
/** 遊ぶところの幅（つみきの位置はこの中の左の端） */
export const W = 100;
/** 土台の幅（真ん中に置く） */
export const BASE_W = 44;
/** 1回の番の時間（秒）。過ぎたら、そのときの位置で落とす */
export const TURN_TIME = 10;

export interface Block {
  x: number;
  w: number;
}
export interface TowerState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  turn: number;
  /** 今のタワー（0 から） */
  tower: number;
  /** 積んだつみき（0 番は土台） */
  blocks: Block[];
  /** 次に積むつみきの幅（widthOf） */
  width: number;
  /** 席ごとの崩した回数 */
  falls: number[];
  /** 直前のできごと（崩れたら、崩れたタワーも） */
  last: { seat: number; fell: boolean; blocks: Block[] } | null;
}
export type TowerAction = { type: "drop"; x: number };

/** タワーの数：始める人が全員同じ回数になるように（2人は4本） */
export const towerCount = (players: number) => (players === 2 ? 4 : players);
export const isOver = (s: TowerState) => s.tower >= towerCount(s.players);
export const BASE: Block = { x: (W - BASE_W) / 2, w: BASE_W };

/** タワー t の n 段目（1 から）のつみきの幅（seed で決まる） */
export function widthOf(seed: number, t: number, n: number): number {
  return randInt(seededRandom(mixSeed(seed, t * 1000 + n)), 18, 30);
}
/** n 段目のつみきが左右に動く速さ（幅/秒。だんだん速く） */
export const speedOf = (n: number) => 36 + n * 3;
/** 動くつみきの位置（左の端）：t 秒たったとき。左右を行ったり来たり */
export function swingAt(w: number, n: number, t: number): number {
  const span = W - w;
  const d = (t * speedOf(n)) % (span * 2);
  return d < span ? d : span * 2 - d;
}

/**
 * 崩れないか：どの段も、その上にのっている全部のつみきの重心（幅を重さとする）が、その段のつみきの上にあること。
 * 一番ぎりぎりの段の余裕（重心から端までの近いほう。マイナスなら崩れる）を返す
 */
export function marginOf(blocks: readonly Block[]): number {
  let m = Infinity;
  let mass = 0;
  let moment = 0;
  for (let i = blocks.length - 1; i >= 1; i--) {
    mass += blocks[i].w;
    moment += blocks[i].w * (blocks[i].x + blocks[i].w / 2);
    const c = moment / mass;
    const below = blocks[i - 1];
    m = Math.min(m, c - below.x, below.x + below.w - c);
  }
  return m;
}

export const rules = defineRules<TowerState, TowerAction, Record<string, never>>({
  id: "tower",
  name: "積み上げタワー",
  category: "action",
  description: "1つのタワーに順番につみきを積む。ずらして積むと、次の人が苦しくなる。崩した人の負け",
  howToPlay: [
    "1つのタワーに、順番につみきを積みます。つみきは左右に動いているので、ちょうどいいところでタップして落とします。",
    `どの段も、上にのっている全部のつみきの重さが、その段からはみ出すと崩れます。わざとずらして、次の人を苦しくするのも作戦。${TURN_TIME}秒たつと、そのときの位置で落ちます。`,
    "崩した人に「崩し」が1つ。タワーを建て直して、次の人から始めます。全部のタワーが終わって、崩しが少ない人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, turn: 0, tower: 0, blocks: [BASE], width: widthOf(seed, 0, 1), falls: Array(base.players).fill(0), last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    const w = s.width;
    if (a?.type !== "drop" || typeof a.x !== "number" || !Number.isFinite(a.x) || a.x < 0 || a.x > W - w) return { ok: false, reason: "その位置には落とせません" };
    const blocks = [...s.blocks, { x: Math.round(a.x * 10) / 10, w }];
    if (marginOf(blocks) >= 0) return { ok: true, state: { ...s, blocks, width: widthOf(s.seed, s.tower, blocks.length), turn: nextSeat(s, s.turn), last: { seat: player, fell: false, blocks: [] } } };
    // 崩れた：崩しを1つ。次のタワーは、次の人から
    const tower = s.tower + 1;
    return {
      ok: true,
      state: {
        ...s,
        tower,
        blocks: [BASE],
        width: widthOf(s.seed, tower, 1),
        turn: tower % s.players,
        falls: s.falls.map((n, i) => (i === player ? n + 1 : n)),
        last: { seat: player, fell: true, blocks },
      },
    };
  }),
  view: hideSeed,
  getResult: (s) => (isOver(s) ? rankResult(s.falls, (i) => labelOf(s.names, i), "回", "崩した回数が少ない", true) : null),
  // CPU：崩れない位置のうち、余裕が一番大きいところをねらう（弱いほど手元がずれる）
  cpuAction: (s, _p, seed, level) => {
    const rand = seededRandom(seed);
    const w = s.width;
    let best = (W - w) / 2;
    let bestM = -Infinity;
    for (let x = 0; x <= W - w; x += 1) {
      const m = marginOf([...s.blocks, { x, w }]);
      if (m > bestM) [best, bestM] = [x, m];
    }
    const err = [12, 6, 2.5][level];
    return { type: "drop", x: Math.max(0, Math.min(W - w, best + (rand() * 2 - 1) * err)) };
  },
});

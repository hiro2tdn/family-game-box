import { randInt } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * ガマンの爆弾ボタン：爆弾のボタンを順番に押す。1回押すごとに1点。自分の番に1〜3回押して、次の人に渡す。
 * 爆弾は FUSE_MIN〜FUSE_MAX 回目のどこかで爆発する（何回目かはシードで決まり、だれにも見えない）。爆発させた人は PENALTY 点へる。
 * 爆弾は「人数×2」個。爆弾ごとに最初に押す人を1人ずつずらす
 */
export const FUSE_MIN = 6;
export const FUSE_MAX = 15;
export const MAX_PRESS = 3;
export const PENALTY = 10;

export interface BombState extends PartyBase {
  seed: number;
  /** 何個目の爆弾か（0 から。bombs で終わり） */
  bomb: number;
  bombs: number;
  /** 今の爆弾が爆発する回数（画面には出さない） */
  fuse: number;
  /** 今の爆弾を押した回数 */
  presses: number;
  turn: number;
  /** この番で押した回数 */
  turnPresses: number;
  scores: number[];
  /** 起きたこと（画面に出す） */
  log: string;
  /** 直前に爆発した（爆発の絵を出す） */
  boom: boolean;
}
export type BombAction = { type: "press" } | { type: "pass" };

export const isOver = (s: BombState) => s.bomb >= s.bombs;
export const fuseOf = (seed: number, bomb: number) => randInt(seededRandom(mixSeed(seed, 200 + bomb)), FUSE_MIN, FUSE_MAX);
/** 次の1回で爆発する見こみ（残っている回数のどれも同じくらい） */
export const riskOf = (s: BombState) => (s.presses + 1 < FUSE_MIN ? 0 : 1 / (FUSE_MAX - s.presses));

export const rules = defineRules<BombState, BombAction, Record<string, never>>({
  id: "bomb",
  name: "ガマンの爆弾ボタン",
  category: "mind",
  description: "爆弾のボタンを押すたびに1点。でも、いつ爆発するかは分からない。どこまでガマンして押す？",
  howToPlay: [
    `自分の番に、爆弾のボタンを1〜${MAX_PRESS}回押して、次の人に渡します。1回押すごとに1点もらえます。`,
    `爆弾は${FUSE_MIN}〜${FUSE_MAX}回目のどこかで爆発します（何回目かはだれにも分かりません）。爆発させた人は${PENALTY}点へります。`,
    "たくさん押せば点はふえるけど、次の人が楽になって、自分が爆発させるかもしれません。爆弾は「人数×2」個。爆弾ごとに最初に押す人が1人ずつずれます。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, bomb: 0, bombs: base.players * 2, fuse: fuseOf(seed, 0), presses: 0, turn: 0, turnPresses: 0, scores: Array(base.players).fill(0), log: "", boom: false };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type === "pass") {
      if (s.turnPresses < 1) return { ok: false, reason: "1回は押してから渡してね" };
      return { ok: true, state: { ...s, turn: nextSeat(s, s.turn), turnPresses: 0, log: `${labelOf(s.names, player)}が${s.turnPresses}回押して渡した`, boom: false } };
    }
    if (a?.type !== "press") return { ok: false, reason: "その操作はできません" };
    if (s.turnPresses >= MAX_PRESS) return { ok: false, reason: `1回の番に押せるのは${MAX_PRESS}回までです` };
    const presses = s.presses + 1;
    if (presses >= s.fuse) {
      // 爆発：次の爆弾へ。最初に押す人は1人ずつずらす
      const bomb = s.bomb + 1;
      return {
        ok: true,
        state: {
          ...s,
          bomb,
          fuse: fuseOf(s.seed, bomb),
          presses: 0,
          turn: bomb % s.players,
          turnPresses: 0,
          scores: s.scores.map((x, i) => (i === player ? x - PENALTY : x)),
          log: `ドカーン！ ${presses}回目で${labelOf(s.names, player)}の爆弾が爆発（−${PENALTY}点）`,
          boom: true,
        },
      };
    }
    const scores = s.scores.map((x, i) => (i === player ? x + 1 : x));
    const turnPresses = s.turnPresses + 1;
    // 押せる回数を使いきったら、自動で渡す
    if (turnPresses >= MAX_PRESS) return { ok: true, state: { ...s, presses, scores, turn: nextSeat(s, s.turn), turnPresses: 0, log: `${labelOf(s.names, player)}が${MAX_PRESS}回押して渡した`, boom: false } };
    return { ok: true, state: { ...s, presses, scores, turnPresses, log: "", boom: false } };
  }),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", `${s.bombs}個の爆弾の合計`) : null),
  // CPU：爆発しそうな見こみが小さいうちは押す。1回は必ず押す
  cpuAction: (s, _p, seed) => {
    if (s.turnPresses === 0) return { type: "press" };
    const rand = seededRandom(seed);
    return riskOf(s) < 0.14 + rand() * 0.1 ? { type: "press" } : { type: "pass" };
  },
});

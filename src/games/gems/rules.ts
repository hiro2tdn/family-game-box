import { roundsRules, type RoundsState } from "../../platform/kit/rounds";
import { gridOf } from "../../platform/kit/grid";

/**
 * 宝石あつめ：みんな盤の真ん中からスタートし、みんな同時に1マス動いて宝石を取りあう。
 * 動いたあと、宝石のマスに1人だけいればその人のもの。2人以上が同じマスに来たら、だれも取れない（宝石は残る）。
 * みんな同じ場所から同時に動くので、順番の有利不利がない
 */
export const SIZE = 7;
export const CENTER = (SIZE >> 1) * SIZE + (SIZE >> 1);
export const ROUNDS = 16;

export interface GemsExtra {
  /** 席ごとの今いるマス */
  pos: number[];
  /** マスごとの宝石の点（なければ 0） */
  gems: number[];
}
export type GemsState = RoundsState<GemsExtra>;

const { rc } = gridOf(SIZE);
export const dist = (a: number, b: number) => {
  const [ar, ac] = rc(a);
  const [br, bc] = rc(b);
  return Math.abs(ar - br) + Math.abs(ac - bc);
};
/** そのマスから動ける先（その場にとどまる、か 縦・横に1マス） */
export function movesFrom(i: number): number[] {
  const [r, c] = rc(i);
  const list = [i];
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) list.push(nr * SIZE + nc);
  }
  return list;
}
/** 真ん中を中心に 90° 回したマス */
const turn90 = (i: number) => {
  const [r, c] = rc(i);
  return c * SIZE + (SIZE - 1 - r);
};

/**
 * 宝石の並び：左上の 3×4 の区画に4つ置き、それを 90° ずつ回して4か所に同じように置く（どの向きも同じ。全部で16個）
 */
export function makeGems(rand: () => number): number[] {
  const gems = Array(SIZE * SIZE).fill(0);
  const block: number[] = [];
  for (let r = 0; r < SIZE >> 1; r++) for (let c = 0; c <= SIZE >> 1; c++) if (dist(r * SIZE + c, CENTER) >= 2) block.push(r * SIZE + c);
  const values = [1, 1, 2, 3];
  for (const v of values) {
    const room = block.filter((i) => gems[i] === 0);
    let at = room[Math.floor(rand() * room.length)];
    for (let k = 0; k < 4; k++) {
      gems[at] = v;
      at = turn90(at);
    }
  }
  return gems;
}

export const gemsLeft = (s: GemsState) => s.extra.gems.filter((g) => g > 0).length;

export const rules = roundsRules<GemsExtra>({
  id: "gems",
  name: "宝石あつめ",
  category: "territory",
  description: "みんな同時に1マスずつ動いて宝石を取りあう。同じ宝石に同時に着いたら、だれも取れない",
  howToPlay: [
    "みんな盤の真ん中からスタートします。毎回、縦・横に1マス動くか、その場にとどまるかを選びます（光っているマスをタップ）。",
    "動いたあと、宝石のマスに1人だけいたら、その宝石の点（1〜3点）がもらえます。",
    "2人以上が同じ宝石のマスに着いたら、ぶつかってだれも取れません（宝石は残ります）。ゆずるか、ねばるか…",
    `宝石がなくなるか、${ROUNDS}回動いたらおわり。点の合計が一番多い人の勝ちです。`,
  ],
  rounds: ROUNDS,
  unit: "点",
  init: (players, rand) => ({ pos: Array(players).fill(CENTER), gems: makeGems(rand) }),
  choices: (s, seat) => movesFrom(s.extra.pos[seat]),
  resolve: (s, picks) => {
    const pos = picks.map(Number);
    const gems = [...s.extra.gems];
    const points = Array(s.players).fill(0);
    let bumped = false;
    let taken = 0;
    for (const at of new Set(pos)) {
      if (gems[at] <= 0) continue;
      const here = pos.map((p, k) => (p === at ? k : -1)).filter((k) => k >= 0);
      if (here.length === 1) {
        points[here[0]] += gems[at];
        gems[at] = 0;
        taken++;
      } else bumped = true;
    }
    const note = bumped ? "同じ宝石でぶつかった！" : taken ? "宝石を取った！" : "";
    return { points, extra: { pos, gems }, note };
  },
  endEarly: (s) => gemsLeft(s) === 0,
  reason: () => "取った宝石の点",
  // CPU：近くて点の大きい宝石へ。ほかの人も同時に来られる宝石のマスは、少しさける
  cpuPick: (s, seat, rand) => {
    const { pos, gems } = s.extra;
    const others = pos.filter((_p, k) => k !== seat);
    let best = pos[seat];
    let bestV = -Infinity;
    for (const d of movesFrom(pos[seat])) {
      let v = 0;
      gems.forEach((g, i) => {
        if (g <= 0) return;
        let w = g / (1 + dist(d, i));
        if (i === d && others.some((o) => dist(o, i) <= 1)) w *= 0.4 + rand() * 0.4;
        v = Math.max(v, w);
      });
      v += rand() * 0.05;
      if (v > bestV) {
        bestV = v;
        best = d;
      }
    }
    return best;
  },
});

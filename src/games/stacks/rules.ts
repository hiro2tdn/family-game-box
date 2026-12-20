import { pickBest } from "../../platform/kit/cpu";
import { DIRS4, idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * 重ね取り：一番上が自分のコマの山から、上の k 個を持ち上げて、ちょうど k マス先（縦・横）に重ねる。
 * 山が MAX_HEIGHT 個より高くなったら、下からはみ出た分を取る（ほかの人のコマは取ったコマ、自分のコマは持ちゴマ）。
 * 持ちゴマは、動かす代わりに好きなマスへ1個置ける。1人 MAX_TURNS 回ずつ動かしたら、持っているコマの多い人の勝ち
 * （動かせる人が1人になったら、そこで終わり）
 */
export const G = { cols: 6, rows: 6 };
export const MAX_HEIGHT = 3;
/** 1人がこの回数ずつ動かしたら終わり */
export const MAX_TURNS = 12;

export interface StacksState extends PartyBase {
  /** マスごとの山（下から上へ、席の番号） */
  stacks: number[][];
  /** 持ちゴマの数 */
  reserve: number[];
  /** 取ったほかの人のコマの数 */
  taken: number[];
  turn: number;
  moves: number;
  last: { seat: number; from: number; to: number; taken: number; kept: number } | null;
}
export type StacksAction = { type: "move"; from: number; to: number } | { type: "drop"; at: number };

/** 真ん中 4×4 の並び（左上 2×2 を 90° ずつ回して、席を1つずつずらす。どの席も同じ形になる） */
const BASE = [
  [0, 1],
  [3, 2],
];
/** 真ん中 4×4 の、席ごとのマス（左上 2×2 を時計回りに 90° 回すたびに席を1つずらす） */
const START: number[][] = (() => {
  const seats = Array.from({ length: 4 }, () => Array(4).fill(0));
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 2; x++) {
      let [yy, xx] = [y, x];
      for (let q = 0; q < 4; q++) {
        seats[yy][xx] = (BASE[y][x] + q) % 4;
        [yy, xx] = [xx, 3 - yy];
      }
    }
  return seats;
})();

export const topOf = (s: StacksState, i: number) => (s.stacks[i].length ? s.stacks[i][s.stacks[i].length - 1] : -1);
/** 動かす先（1〜山の高さマス先）。to → 持ち上げる数 */
export function targetsOf(s: StacksState, from: number): Map<number, number> {
  const out = new Map<number, number>();
  const h = s.stacks[from].length;
  const { r, c } = rcOf(G, from);
  for (const [dr, dc] of DIRS4)
    for (let k = 1; k <= h; k++) if (inGrid(G, r + dr * k, c + dc * k)) out.set(idxOf(G, r + dr * k, c + dc * k), k);
  return out;
}
export const canMove = (s: StacksState, p: number) => s.reserve[p] > 0 || s.stacks.some((_, i) => topOf(s, i) === p);
export const movers = (s: StacksState) => Array.from({ length: s.players }, (_, p) => p).filter((p) => canMove(s, p));
export const isOver = (s: StacksState) => movers(s).length <= 1 || s.moves >= MAX_TURNS * s.players;
/** 持っているコマ（一番上が自分の山のコマ全部＋持ちゴマ） */
export const scoreOf = (s: StacksState, p: number) =>
  s.reserve[p] + s.stacks.reduce((a, st, i) => a + (topOf(s, i) === p ? st.length : 0), 0);

/** 山 to に pieces を重ね、はみ出たら下から取る */
function land(s: StacksState, player: number, stacks: number[][], to: number, pieces: number[]) {
  const pile = [...stacks[to], ...pieces];
  const over = pile.splice(0, Math.max(0, pile.length - MAX_HEIGHT));
  stacks[to] = pile;
  const taken = over.filter((p) => p !== player).length;
  const kept = over.length - taken;
  return {
    taken,
    kept,
    reserve: s.reserve.map((x, i) => (i === player ? x + kept : x)),
    takenAll: s.taken.map((x, i) => (i === player ? x + taken : x)),
  };
}

export function apply(s: StacksState, a: StacksAction, player: number): StacksState | null {
  const stacks = s.stacks.map((st) => st.slice());
  let from = -1;
  let pieces: number[];
  if (a?.type === "move") {
    if (!(a.from >= 0 && a.from < stacks.length) || topOf(s, a.from) !== player) return null;
    const k = targetsOf(s, a.from).get(a.to);
    if (k === undefined) return null;
    from = a.from;
    pieces = stacks[from].splice(stacks[from].length - k, k);
  } else if (a?.type === "drop") {
    if (!(a.at >= 0 && a.at < stacks.length) || s.reserve[player] <= 0) return null;
    pieces = [player];
  } else return null;
  const to = a.type === "move" ? a.to : a.at;
  const r = land(s, player, stacks, to, pieces);
  const reserve = a.type === "drop" ? r.reserve.map((x, i) => (i === player ? x - 1 : x)) : r.reserve;
  const next: StacksState = { ...s, stacks, reserve, taken: r.takenAll, moves: s.moves + 1, last: { seat: player, from, to, taken: r.taken, kept: r.kept } };
  // 動かせない人は飛ばす
  let turn = nextSeat(s, player);
  for (let k = 0; k < s.players && !canMove(next, turn); k++) turn = nextSeat(s, turn);
  return { ...next, turn };
}

export const rules = defineRules<StacksState, StacksAction, Record<string, never>>({
  id: "stacks",
  name: "重ね取り",
  category: "territory",
  description: "山の上に重ねたら、その山はまるごと自分のもの。高くなりすぎたら、はみ出た下のコマを取る",
  howToPlay: [
    "一番上が自分のコマの山を動かせます。上から何個持ち上げるかで、動く距離が決まります（1個なら1マス、3個なら3マス。縦・横にまっすぐ）。",
    "動いた先に山があれば、その上に重ねます。重ねると、下のコマは上の人のものになって動かせなくなります。",
    `山は${MAX_HEIGHT}個まで。高くなりすぎたら、はみ出た下のコマを取ります。ほかの人のコマは取ったコマ、自分のコマは持ちゴマになります。`,
    "持ちゴマは、動かす代わりに好きなマス（山の上でもよい）へ1個置けます。",
    `1人${MAX_TURNS}回ずつ動かしたら終わり。持っているコマ（一番上が自分の色の山のコマ全部と持ちゴマ）が一番多い人の勝ち。動かせる人が1人だけになったら、そこで終わりです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const stacks: number[][] = Array.from({ length: G.cols * G.rows }, () => []);
    for (let r = 1; r <= 4; r++)
      for (let c = 1; c <= 4; c++) {
        const seat = START[r - 1][c - 1];
        // 2人：向かい合う席どうしをまとめる。3人：4番目の席のマスは空き
        const p = base.players === 2 ? seat % 2 : seat;
        if (p < base.players) stacks[idxOf(G, r, c)] = [p];
      }
    const zero = Array(base.players).fill(0);
    return { ...base, stacks, reserve: zero.slice(), taken: zero.slice(), turn: 0, moves: 0, last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    const next = apply(s, a, player);
    return next ? { ok: true, state: next } : { ok: false, reason: "そこへは動かせません" };
  }),
  getResult: (s) => {
    if (!isOver(s)) return null;
    const alive = movers(s);
    return rankResult(
      Array.from({ length: s.players }, (_, p) => scoreOf(s, p)),
      (i) => labelOf(s.names, i),
      "個",
      alive.length === 1 ? `動かせるのは ${labelOf(s.names, alive[0])} だけ` : "持っているコマの数",
    );
  },
  // CPU：取れる数・持ちゴマ・一番上をとれる山が多くなる手。次の人に取られやすい高い山は少しさける
  cpuAction: (s, p, seed) => {
    const acts: StacksAction[] = [];
    s.stacks.forEach((_, i) => {
      if (topOf(s, i) === p) for (const to of targetsOf(s, i).keys()) acts.push({ type: "move", from: i, to });
    });
    if (s.reserve[p] > 0) s.stacks.forEach((_, at) => acts.push({ type: "drop", at }));
    return pickBest(
      acts,
      (a) => {
        const n = apply(s, a, p)!;
        const mine = scoreOf(n, p) - scoreOf(s, p);
        const others = Array.from({ length: s.players }, (_, q) => q).filter((q) => q !== p).reduce((x, q) => x + scoreOf(s, q) - scoreOf(n, q), 0);
        return mine * 2 + others * 2 + n.last!.taken * 4 + (a.type === "drop" ? -1 : 0);
      },
      seededRandom(seed),
    );
  },
});

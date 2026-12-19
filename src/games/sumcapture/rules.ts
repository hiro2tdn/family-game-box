import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { HIDDEN, hideAll, hideHands, hideSeed } from "../../platform/kit/hide";

/**
 * スコパ：40枚（4マーク × 1〜10）。手札を1枚出し、場の同じ数のカード1枚か（あればそれを取るしかない）、
 * たして同じ数になる組を取る。場を空にしたら「スコパ」で1点。配り終わったら、カードの枚数・★の枚数・★の7・プリミエラで点。
 * 11点に先に届いた人の勝ち（MAX_DEALS 回まで）
 */
export const RANKS = 10;
export const HAND = 3;
export const GOAL = 11;
export const MAX_DEALS = 5;
/** 金貨のマーク（★） */
export const COINS = 0;
/** セッテベッロ（★の7） */
export const SETTEBELLO = COINS * RANKS + 6;
export const card = (id: number) => cardOf(id, RANKS);
export const rankOf = (id: number) => card(id).rank;
/** プリミエラの点（7 が一番高い） */
export const primeOf = (id: number) => [0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10][rankOf(id)];

export interface SumState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  deal: number;
  pile: number[];
  hands: number[][];
  table: number[];
  /** この配りで取ったカード */
  piles: number[][];
  scopas: number[];
  /** これまでの点 */
  score: number[];
  turn: number;
  /** 最後に取った人（配り終わりに場に残ったカードをもらう） */
  lastTaker: number;
  over: boolean;
  last: { seat: number; id: number; took: number[]; scopa: boolean } | null;
  /** 前の配りの点の内わけ */
  lastDeal: { points: number[]; awards: { what: string; seat: number }[] } | null;
}
export type SumAction = { type: "play"; id: number; take: number[] };

/** 場から、合計が n になる組（全部） */
export function combos(table: number[], n: number): number[][] {
  const out: number[][] = [];
  const walk = (i: number, left: number, cur: number[]) => {
    if (left === 0 && cur.length) out.push(cur);
    if (left <= 0) return;
    for (let k = i; k < table.length; k++) if (rankOf(table[k]) <= left) walk(k + 1, left - rankOf(table[k]), [...cur, table[k]]);
  };
  walk(0, n, []);
  return out;
}
/** 取れる組：同じ数のカードがあれば、その1枚だけ。なければ、たして同じ数になる組 */
export function captures(table: number[], n: number): number[][] {
  const same = table.filter((id) => rankOf(id) === n);
  return same.length ? same.map((id) => [id]) : combos(table, n);
}

/** プリミエラ：マークごとに一番高いカードの点の合計（取っていないマークがあれば 0） */
export function primiera(ids: number[]): number {
  let total = 0;
  for (let suit = 0; suit < 4; suit++) {
    const best = Math.max(0, ...ids.filter((id) => card(id).suit === suit).map(primeOf));
    if (!best) return 0;
    total += best;
  }
  return total;
}

/** 一番多い人が1人なら、その人に1点 */
const mostGets = (values: number[]) => {
  const best = Math.max(...values);
  return values.filter((v) => v === best).length === 1 ? values.indexOf(best) : -1;
};

/** 配り終わりの点：枚数・★の枚数・★の7・プリミエラ 各1点と、スコパ */
export function dealPoints(s: Pick<SumState, "piles" | "scopas">): NonNullable<SumState["lastDeal"]> {
  const points = s.scopas.slice();
  const awards: { what: string; seat: number }[] = [];
  const give = (seat: number, what: string) => {
    if (seat < 0) return;
    points[seat]++;
    awards.push({ what, seat });
  };
  give(mostGets(s.piles.map((p) => p.length)), "枚数");
  give(mostGets(s.piles.map((p) => p.filter((id) => card(id).suit === COINS).length)), "★の枚数");
  give(s.piles.findIndex((p) => p.includes(SETTEBELLO)), "★の7");
  give(mostGets(s.piles.map(primiera)), "プリミエラ");
  return { points, awards };
}

function deal(s: Omit<SumState, "pile" | "hands" | "table" | "turn">): SumState {
  const pile = shuffledIds(RANKS * 4, seededRandom(mixSeed(s.seed, s.deal)));
  const table = pile.splice(-4, 4);
  const hands = Array.from({ length: s.players }, () => pile.splice(-HAND, HAND));
  // 配りごとに、最初の人を1つずつずらす
  return { ...s, pile, hands, table, turn: s.deal % s.players };
}

export const rules = defineRules<SumState, SumAction, Record<string, never>>({
  id: "sumcapture",
  name: "スコパ",
  category: "world",
  description: "手札を1枚出して、場の同じ数か、たして同じ数になるカードを取る。場を空にしたらスコパ。11点を先に取った人の勝ち",
  howToPlay: [
    `カードは4マーク × 1〜${RANKS} の40枚。場に4枚並べ、1人${HAND}枚ずつ配ります。手札がなくなったら、山がなくなるまで${HAND}枚ずつ配ります。`,
    "自分の番に手札を1枚出します。場に同じ数があれば、その1枚を取ります（同じ数があるときは、たし算では取れません）。なければ、場のカードを何枚かたして同じ数になる組を取れます（例：7 で 3 と 4）。",
    "取れるときは必ず取ります。取れないときは、出したカードを場に置きます。",
    "取って場が空になったら「スコパ」で1点（山も手札もなくなった最後の1枚は除く）。",
    "山と手札がなくなったら、場に残ったカードは最後に取った人のもの。取ったカードで点：枚数が一番多い人、★の枚数が一番多い人、★の7を取った人、プリミエラ（マークごとの一番いいカード：7、6、1、5、4、3、2、8〜10 の順）が一番いい人に1点ずつ（同じなら点なし）。",
    `配り直して続け、${GOAL}点以上で一番多い人の勝ち（${MAX_DEALS}回配ったら終わり）。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const zeros = () => Array(base.players).fill(0);
    return deal({ ...base, seed, deal: 0, piles: Array.from({ length: base.players }, () => []), scopas: zeros(), score: zeros(), lastTaker: -1, over: false, last: null, lastDeal: null });
  },
  ...turnRules((s) => s.over, (s, a, player) => {
    if (a?.type !== "play" || !s.hands[player].includes(a.id) || !Array.isArray(a.take)) return { ok: false, reason: "その操作はできません" };
    const take = a.take;
    const options = captures(s.table, rankOf(a.id));
    if (!take.length && options.length) return { ok: false, reason: "取れるときは取ってね" };
    if (take.length && !options.some((o) => o.length === take.length && o.every((id) => take.includes(id)))) {
      return { ok: false, reason: options.some((o) => o.length === 1) ? "同じ数のカードを1枚取ってね" : "たして同じ数になるように選んでね" };
    }
    const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => x !== a.id) : [...h]));
    let table = take.length ? s.table.filter((x) => !take.includes(x)) : [...s.table, a.id];
    const lastCard = !s.pile.length && hands.every((h) => h.length === 0);
    const scopa = take.length > 0 && table.length === 0 && !lastCard;
    let piles = s.piles.map((p, i) => (i === player && take.length ? [...p, ...take, a.id] : p));
    const scopas = s.scopas.map((t, i) => (i === player && scopa ? t + 1 : t));
    const lastTaker = take.length ? player : s.lastTaker;
    const pile = [...s.pile];
    const last = { seat: player, id: a.id, took: take, scopa };
    if (!hands.every((h) => h.length === 0)) {
      let turn = nextSeat(s, player);
      for (let k = 0; k < s.players && hands[turn].length === 0; k++) turn = nextSeat(s, turn);
      return { ok: true, state: { ...s, hands, table, piles, scopas, lastTaker, turn, last } };
    }
    // みんなの手札がなくなったら配る
    if (pile.length) {
      for (let p = 0; p < s.players; p++) hands[p] = pile.splice(-HAND, HAND);
      return { ok: true, state: { ...s, pile, hands, table, piles, scopas, lastTaker, turn: nextSeat(s, player), last } };
    }
    // 山もなくなったら、この配りの点を数える
    if (lastTaker >= 0) piles = piles.map((p, i) => (i === lastTaker ? [...p, ...table] : p));
    table = [];
    const lastDeal = dealPoints({ piles, scopas });
    const score = s.score.map((x, i) => x + lastDeal.points[i]);
    const best = Math.max(...score);
    const over = s.deal + 1 >= MAX_DEALS || (best >= GOAL && score.filter((x) => x === best).length === 1);
    const done = { ...s, hands, table, piles, scopas, lastTaker, score, last, lastDeal };
    if (over) return { ok: true, state: { ...done, pile, over: true } };
    return {
      ok: true,
      state: deal({ ...done, deal: s.deal + 1, piles: Array.from({ length: s.players }, () => []), scopas: Array(s.players).fill(0), lastTaker: -1 }),
    };
  }),
  // 山と、ほかの人の手札は隠す
  view: (s, seat) => ({ ...hideSeed(s), pile: hideAll(s.pile, HIDDEN), hands: hideHands(s.hands, seat, HIDDEN) }),
  getResult: (s) => (s.over ? rankResult(s.score, (i) => labelOf(s.names, i), "点", `${GOAL}点先取（枚数・★の枚数・★の7・プリミエラ・スコパ）`) : null),
  // CPU：スコパ、★の7、たくさん取れる手の順。取れなければ、一番小さいカードを置く
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const moves: SumAction[] = [];
    for (const id of s.hands[p]) for (const c of captures(s.table, rankOf(id))) moves.push({ type: "play", id, take: c });
    if (moves.length) {
      const value = (m: SumAction) =>
        m.take.length + (m.take.length === s.table.length ? 10 : 0) + ([...m.take, m.id].includes(SETTEBELLO) ? 6 : 0) + [...m.take, m.id].filter((id) => card(id).suit === COINS).length;
      return pickBest(moves, value, rand);
    }
    return { type: "play", id: pickBest(s.hands[p], (id) => -rankOf(id) - (id === SETTEBELLO ? 20 : 0), rand), take: [] };
  },
});

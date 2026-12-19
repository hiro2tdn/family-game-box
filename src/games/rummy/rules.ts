import { cardOf, shuffledIds, sortHand, makeDeck } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideHands } from "../../platform/kit/hide";

/**
 * セブンブリッジ：手札7枚。自分の番には、山札か捨て札から1枚引き、そろった組（同じ数3枚以上、同じマークで続いた数3枚以上）や
 * 7（1枚でもよい）を出し、出した組に付け足し、最後に1枚捨てる。捨てたカードは、同じ数を2枚持つ人が「ポン」で取れる。
 * 先に手札をなくした人の勝ち。ほかの人は残った手札の点（11〜13 は10点）で順位
 */
export const HAND = 7;
const DECK = makeDeck();
const rankOf = (id: number) => cardOf(id).rank;
const suitOf = (id: number) => cardOf(id).suit;

export interface RummyState extends PartyBase {
  stock: number[];
  discard: number[];
  hands: number[][];
  /** 場に出した組（席ごと） */
  melds: number[][][];
  turn: number;
  /** draw：引く／play：出す・付ける・捨てる／pon：捨てたカードをポンするか、持っている人が答える */
  phase: "draw" | "play" | "pon";
  /** ポンの答え（null はまだ、ポンできない人は false） */
  pons: (boolean | null)[];
  winner: number;
  over: boolean;
  /** 直前に引いた捨て札（そのまま捨てるのはだめ） */
  tookDiscard: number;
  last: { seat: number; what: "pon" | "meld" | "layoff" | "discard"; ids: number[] } | null;
}
export type RummyAction =
  | { type: "draw"; from: "stock" | "discard" }
  | { type: "meld"; ids: number[] }
  | { type: "layoff"; id: number; seat: number; meld: number }
  | { type: "discard"; id: number }
  | { type: "pon" }
  | { type: "skip" };

/** 続いた数か（1 は 13 の次にもなれる：12・13・1） */
function isRun(ids: number[], min: number): boolean {
  if (ids.length < min || !ids.every((i) => suitOf(i) === suitOf(ids[0]))) return false;
  const consecutive = (rs: number[]) => rs.sort((a, b) => a - b).every((r, k) => k === 0 || r === rs[k - 1] + 1);
  const rs = ids.map(rankOf);
  return consecutive([...rs]) || consecutive(rs.map((r) => (r === 1 ? 14 : r)));
}

/** 出せる組：同じ数3枚以上、同じマークで続いた数3枚以上、7だけ（1枚から） */
export function isMeld(ids: number[]): boolean {
  if (!ids.length || new Set(ids).size !== ids.length) return false;
  if (ids.every((i) => rankOf(i) === 7)) return true;
  if (ids.length >= 3 && ids.every((i) => rankOf(i) === rankOf(ids[0]))) return true;
  return isRun(ids, 3);
}

/** 組に1枚付け足せるか（7の組には、7か、同じマークの6・8もつけられる） */
export function canLayoff(meld: number[], id: number): boolean {
  const all = [...meld, id];
  return isMeld(all) || (isRun(all, 2) && all.some((i) => rankOf(i) === 7));
}

/** 手札の中から見つかる組（同じ数→続き数→7の順に、なるべく多く） */
export function findMelds(hand: number[]): number[][] {
  const left = [...hand];
  const out: number[][] = [];
  const take = (ids: number[]) => {
    out.push(ids);
    ids.forEach((i) => left.splice(left.indexOf(i), 1));
  };
  for (let rank = 13; rank >= 1; rank--) {
    const same = left.filter((i) => rankOf(i) === rank);
    if (same.length >= 3) take(same);
  }
  for (let suit = 0; suit < 4; suit++) {
    const ranks = left.filter((i) => suitOf(i) === suit).sort((a, b) => rankOf(a) - rankOf(b));
    let run: number[] = [];
    const runs: number[][] = [];
    for (const i of ranks) {
      if (run.length && rankOf(i) !== rankOf(run[run.length - 1]) + 1) {
        if (run.length >= 3) runs.push(run);
        run = [];
      }
      run.push(i);
    }
    if (run.length >= 3) runs.push(run);
    runs.forEach(take);
  }
  const sevens = left.filter((i) => rankOf(i) === 7);
  if (sevens.length) take(sevens);
  return out;
}

/** 手札の点（1〜10 はその数、11〜13 は10点） */
export const handPoints = (hand: number[]) => hand.reduce((a, id) => a + Math.min(10, rankOf(id)), 0);
/** ポンできる人（捨てた人のほかで、同じ数を2枚以上持っている人） */
export const ponnersOf = (s: RummyState, seat: number, id: number) =>
  s.hands.map((h, i) => (i !== seat && h.filter((x) => rankOf(x) === rankOf(id)).length >= 2 ? i : -1)).filter((i) => i >= 0);
export const actorsOf = (s: RummyState): number[] => {
  if (s.over) return [];
  if (s.phase === "pon") return s.pons.map((p, i) => (p === null ? i : -1)).filter((i) => i >= 0);
  return [s.turn];
};
const sortH = (h: number[]) => sortHand(h, DECK);

export const rules = defineRules<RummyState, RummyAction, Record<string, never>>({
  id: "rummy",
  name: "セブンブリッジ",
  category: "classic",
  description: "1枚引いて、そろった組や7を出して、1枚捨てる。捨て札はポンもできる。先に手札をなくした人の勝ち",
  howToPlay: [
    `トランプ52枚。手札は${HAND}枚。自分の番には、山札か捨て札（一番上）から1枚引きます。`,
    "そろった組（同じ数が3枚以上、または同じマークで続いた数が3枚以上。12・13・1 もつながります）があれば、選んで「出す」で場に出せます。7だけは1枚でも出せます。",
    "一度でも組を出した人は、自分やほかの人の出した組に、手札を1枚ずつ付け足せます（手札を選んで、場の組をタップ）。7の組には、同じマークの6や8も付けられます。",
    "最後に1枚選んで「捨てる」と番が終わります（引いた捨て札をそのまま捨てるのはだめ）。",
    "ポン：捨てられたカードと同じ数を2枚持っている人は「ポン」で取って3枚の組を出し、1枚捨てて、その人の次の人から続きます。",
    "先に手札がなくなった人の勝ち。山札がなくなったらおわり。ほかの人は、残った手札の点（1〜10 はその数、11〜13 は10点）が少ない順です。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const deck = shuffledIds(52, seededRandom(seed));
    const hands = Array.from({ length: base.players }, (_x, i) => sortH(deck.slice(i * HAND, (i + 1) * HAND)));
    const rest = deck.slice(base.players * HAND);
    return {
      ...base,
      stock: rest.slice(1),
      discard: [rest[0]],
      hands,
      melds: Array.from({ length: base.players }, () => []),
      turn: 0,
      phase: "draw",
      pons: Array(base.players).fill(false),
      winner: -1,
      over: false,
      tookDiscard: -1,
      last: null,
    };
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (!actorsOf(s).includes(player)) return { ok: false, reason: "まだ番ではありません" };
    const hand = s.hands[player];
    const setHand = (h: number[]) => s.hands.map((x, i) => (i === player ? h : x));
    if (s.phase === "pon") {
      if (a?.type !== "pon" && a?.type !== "skip") return { ok: false, reason: "ポンするか、しないかを選んでね" };
      const pons = s.pons.map((x, i) => (i === player ? a.type === "pon" : x));
      if (pons.some((x) => x === null)) return { ok: true, state: { ...s, pons } };
      // ポンした人のうち、捨てた人の次の席に近い人が取る
      let taker = -1;
      for (let k = 1; k < s.players && taker < 0; k++) if (pons[(s.turn + k) % s.players]) taker = (s.turn + k) % s.players;
      const cleared = { ...s, pons: Array(s.players).fill(false) };
      if (taker < 0) return { ok: true, state: { ...cleared, phase: "draw", turn: nextSeat(s, s.turn) } };
      const top = s.discard[s.discard.length - 1];
      const two = s.hands[taker].filter((x) => rankOf(x) === rankOf(top)).slice(0, 2);
      const meld = [top, ...two];
      const left = s.hands[taker].filter((x) => !two.includes(x));
      const next: RummyState = {
        ...cleared,
        discard: s.discard.slice(0, -1),
        hands: s.hands.map((h, i) => (i === taker ? left : h)),
        melds: s.melds.map((m, i) => (i === taker ? [...m, meld] : m)),
        turn: taker,
        phase: "play",
        tookDiscard: -1,
        last: { seat: taker, what: "pon", ids: meld },
      };
      return { ok: true, state: left.length ? next : { ...next, winner: taker, over: true } };
    }
    if (a?.type === "draw" && s.phase === "draw") {
      if (a.from === "stock") {
        if (!s.stock.length) return { ok: true, state: { ...s, over: true } };
        return { ok: true, state: { ...s, stock: s.stock.slice(1), hands: setHand(sortH([...hand, s.stock[0]])), phase: "play", tookDiscard: -1 } };
      }
      if (a.from === "discard" && s.discard.length) {
        const top = s.discard[s.discard.length - 1];
        return { ok: true, state: { ...s, discard: s.discard.slice(0, -1), hands: setHand(sortH([...hand, top])), phase: "play", tookDiscard: top } };
      }
      return { ok: false, reason: "そこからは引けません" };
    }
    if (s.phase !== "play") return { ok: false, reason: "今はできません" };
    if (a?.type === "meld") {
      if (!Array.isArray(a.ids) || !a.ids.every((i) => hand.includes(i)) || !isMeld(a.ids)) return { ok: false, reason: "そろった組ではありません" };
      const left = hand.filter((i) => !a.ids.includes(i));
      const next: RummyState = { ...s, hands: setHand(left), melds: s.melds.map((m, i) => (i === player ? [...m, a.ids] : m)), last: { seat: player, what: "meld", ids: a.ids } };
      return { ok: true, state: left.length ? next : { ...next, winner: player, over: true } };
    }
    if (a?.type === "layoff") {
      if (!s.melds[player].length) return { ok: false, reason: "組を一度出してから付けられます" };
      const meld = s.melds[a.seat]?.[a.meld];
      if (!hand.includes(a.id) || !meld || !canLayoff(meld, a.id)) return { ok: false, reason: "その組には付けられません" };
      const left = hand.filter((i) => i !== a.id);
      const melds = s.melds.map((ms, i) => (i === a.seat ? ms.map((m, k) => (k === a.meld ? sortH([...m, a.id]) : m)) : ms));
      const next: RummyState = { ...s, hands: setHand(left), melds, last: { seat: player, what: "layoff", ids: [a.id] } };
      return { ok: true, state: left.length ? next : { ...next, winner: player, over: true } };
    }
    if (a?.type === "discard") {
      if (!hand.includes(a.id) || (a.id === s.tookDiscard && hand.length > 1)) return { ok: false, reason: "そのカードは捨てられません" };
      const left = hand.filter((i) => i !== a.id);
      const next: RummyState = { ...s, hands: setHand(left), discard: [...s.discard, a.id], tookDiscard: -1, last: { seat: player, what: "discard", ids: [a.id] } };
      if (!left.length) return { ok: true, state: { ...next, winner: player, over: true } };
      const ponners = ponnersOf(next, player, a.id);
      if (ponners.length) return { ok: true, state: { ...next, phase: "pon", pons: next.pons.map((_, i) => (ponners.includes(i) ? null : false)) } };
      if (!next.stock.length) return { ok: true, state: { ...next, over: true } };
      return { ok: true, state: { ...next, phase: "draw", turn: nextSeat(s, player) } };
    }
    return { ok: false, reason: "今はできません" };
  },
  getTurn: (s) => (s.over || s.phase === "pon" ? -1 : s.turn),
  getActors: actorsOf,
  // 山札と、ほかの人の手札は隠す（捨て札と組は、みんなに見えている）
  view: (s, seat) => ({ ...s, stock: hideAll(s.stock, HIDDEN), hands: hideHands(s.hands, seat, HIDDEN) }),
  getResult: (s) => {
    if (!s.over) return null;
    const pts = s.hands.map(handPoints);
    return rankResult(pts, (i) => labelOf(s.names, i), "点", s.winner >= 0 ? `${labelOf(s.names, s.winner)}が上がり（残った手札の点）` : "山札がなくなった（残った手札の点）", true);
  },
  // CPU：ポンはできればする。捨て札で組ができるなら引く。組があれば出し、付けられれば付ける。捨てるのは、つながりの一番少ない（同じなら大きい）カード
  cpuAction: (s, p) => {
    const hand = s.hands[p];
    if (s.phase === "pon") return { type: "pon" };
    if (s.phase === "draw") {
      const top = s.discard[s.discard.length - 1];
      if (top !== undefined && findMelds([...hand, top]).some((m) => m.includes(top))) return { type: "draw", from: "discard" };
      return { type: "draw", from: "stock" };
    }
    const melds = findMelds(hand);
    if (melds.length) return { type: "meld", ids: melds[0] };
    if (s.melds[p].length) {
      for (const id of hand)
        for (let seat = 0; seat < s.players; seat++)
          for (let k = 0; k < s.melds[seat].length; k++) if (canLayoff(s.melds[seat][k], id)) return { type: "layoff", id, seat, meld: k };
    }
    const link = (i: number) =>
      hand.filter((j) => j !== i && (rankOf(j) === rankOf(i) || (suitOf(j) === suitOf(i) && Math.abs(rankOf(j) - rankOf(i)) <= 2))).length;
    const can = hand.filter((i) => i !== s.tookDiscard || hand.length === 1);
    const id = can.reduce((b, i) => (link(i) < link(b) || (link(i) === link(b) && rankOf(i) > rankOf(b)) ? i : b), can[0]);
    return { type: "discard", id };
  },
});

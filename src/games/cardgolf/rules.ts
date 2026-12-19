import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { HIDDEN, hideAll } from "../../platform/kit/hide";

/**
 * カードゴルフ：1人6枚（2段×3れつ）の裏向きのカードを、引いたカードと入れかえて点を小さくしていく。
 * 同じれつの上下が同じ数なら、そのれつは0点。11と12は10点、13は0点。点の合計が少ない人の勝ち
 */
export const RANKS = 13;
export const SLOTS = 6;
export const card = (id: number) => cardOf(id, RANKS);
/** カードの点：1〜10 はその数、11・12（絵札）は10、13（キング）は0 */
export const valueOf = (id: number) => (card(id).rank === 13 ? 0 : Math.min(card(id).rank, 10));
/** 長くなりすぎないよう、1人この回数の番で終わり */
export const MAX_TURNS = 12;

export interface GolfState extends PartyBase {
  pile: number[];
  discard: number[];
  grids: number[][];
  up: boolean[][];
  turn: number;
  /** 引いたカード（引く前は null）と、どこから引いたか */
  drawn: { id: number; from: "pile" | "discard" } | null;
  /** 全部表になった人（その人の番がもう一度来たらおわり） */
  closer: number;
  turns: number;
  over: boolean;
  last: { seat: number; text: string } | null;
}
export type GolfAction = { type: "draw"; from: "pile" | "discard" } | { type: "swap"; pos: number } | { type: "toss"; flip: number };

/** 点（れつの上下が同じ数なら0。裏向きも数える） */
export function scoreOf(grid: number[]): number {
  let t = 0;
  for (let c = 0; c < 3; c++) {
    const a = grid[c];
    const b = grid[c + 3];
    t += card(a).rank === card(b).rank ? 0 : valueOf(a) + valueOf(b);
  }
  return t;
}
/** 見えている分だけの点（裏向きは数えない） */
export function shownScore(grid: number[], up: boolean[]): number {
  let t = 0;
  for (let c = 0; c < 3; c++) {
    const [i, j] = [c, c + 3];
    if (up[i] && up[j] && card(grid[i]).rank === card(grid[j]).rank) continue;
    t += (up[i] ? valueOf(grid[i]) : 0) + (up[j] ? valueOf(grid[j]) : 0);
  }
  return t;
}

function endTurn(s: GolfState, p: number, text: string): GolfState {
  const closer = s.closer < 0 && s.up[p].every(Boolean) ? p : s.closer;
  const turn = nextSeat(s, p);
  const turns = s.turns + 1;
  const over = (closer >= 0 && turn === closer) || turns >= s.players * MAX_TURNS;
  return { ...s, closer, turn, turns, drawn: null, over, up: over ? s.up.map((u) => u.map(() => true)) : s.up, last: { seat: p, text } };
}

export const rules = defineRules<GolfState, GolfAction, Record<string, never>>({
  id: "cardgolf",
  name: "カードゴルフ",
  category: "world",
  description: "裏向きの6枚を、引いたカードと入れかえて点を小さくしていく。点の合計が少ない人の勝ち",
  howToPlay: [
    "1人6枚（2段×3れつ）を裏向きに並べ、2枚だけ表にしてはじめます。カードの数が点で、11と12は10点、13は0点です。",
    "自分の番に、山（うら）かすて札（表）から1枚ひきます。引いたカードは、自分のカード1枚と入れかえます（入れかえたカードは捨て札へ）。",
    "山から引いたカードがいらないときは、捨てて、自分の裏向きのカードを1枚表にします。",
    "同じれつの上と下が同じ数なら、そのれつは0点になります。",
    "だれかのカードが全部表になったら、ほかの人はあと1回ずつで終わり。全部表にして、点の合計が少ない人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const rand = seededRandom(seed);
    const pile = shuffledIds(RANKS * 4, rand);
    const grids = Array.from({ length: base.players }, () => pile.splice(-SLOTS, SLOTS));
    const up = grids.map(() => {
      const a = Math.floor(rand() * 3);
      return Array.from({ length: SLOTS }, (_, i) => i === a || i === ((a + 1) % 3) + 3);
    });
    const discard = [pile.pop()!];
    return { ...base, pile, discard, grids, up, turn: 0, drawn: null, closer: -1, turns: 0, over: false, last: null };
  },
  ...turnRules((s) => s.over, (s, a, player) => {
    if (a?.type === "draw") {
      if (s.drawn) return { ok: false, reason: "もうひきました" };
      if (a.from === "discard" && s.discard.length) {
        return { ok: true, state: { ...s, discard: s.discard.slice(0, -1), drawn: { id: s.discard[s.discard.length - 1], from: "discard" } } };
      }
      if (a.from === "pile") {
        let pile = [...s.pile];
        let discard = [...s.discard];
        // 山がなくなったら、捨て札（一番上を残す）を山に戻す
        if (!pile.length) {
          pile = discard.slice(0, -1).reverse();
          discard = discard.slice(-1);
        }
        if (!pile.length) return { ok: false, reason: "山がありません" };
        const id = pile.pop()!;
        return { ok: true, state: { ...s, pile, discard, drawn: { id, from: "pile" } } };
      }
      return { ok: false, reason: "その操作はできません" };
    }
    if (a?.type === "swap") {
      if (!s.drawn || !Number.isInteger(a.pos) || a.pos < 0 || a.pos >= SLOTS) return { ok: false, reason: "その操作はできません" };
      const old = s.grids[player][a.pos];
      const grids = s.grids.map((g, i) => (i === player ? g.map((x, k) => (k === a.pos ? s.drawn!.id : x)) : g));
      const up = s.up.map((u, i) => (i === player ? u.map((x, k) => (k === a.pos ? true : x)) : u));
      return { ok: true, state: endTurn({ ...s, grids, up, discard: [...s.discard, old] }, player, `${card(s.drawn.id).rank} と入れかえ`) };
    }
    if (a?.type === "toss") {
      if (!s.drawn || s.drawn.from !== "pile") return { ok: false, reason: "捨て札から引いたカードは、入れかえてね" };
      const hidden = s.up[player].map((x, k) => (x ? -1 : k)).filter((k) => k >= 0);
      if (hidden.length ? !hidden.includes(a.flip) : a.flip !== -1) return { ok: false, reason: "裏向きのカードを選んでね" };
      const up = s.up.map((u, i) => (i === player ? u.map((x, k) => (k === a.flip ? true : x)) : u));
      return { ok: true, state: endTurn({ ...s, up, discard: [...s.discard, s.drawn.id] }, player, `${card(s.drawn.id).rank} を捨てた`) };
    }
    return { ok: false, reason: "その操作はできません" };
  }),
  // 山と、裏向きのカード（自分のも）は隠す
  view: (s) => ({ ...s, pile: hideAll(s.pile, HIDDEN), grids: s.grids.map((g, p) => g.map((id, k) => (s.up[p][k] ? id : HIDDEN))) }),
  getResult: (s) => (s.over ? rankResult(s.grids.map(scoreOf), (i) => labelOf(s.names, i), "点", "カードの点の合計", true) : null),
  // CPU：入れかえたあとの点（裏向きは 6 点とみる）が一番小さくなるところへ
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const guess = (grid: number[], up: boolean[]) => {
      let t = 0;
      for (let c = 0; c < 3; c++) {
        const [i, j] = [c, c + 3];
        if (up[i] && up[j] && card(grid[i]).rank === card(grid[j]).rank) continue;
        t += (up[i] ? valueOf(grid[i]) : 6) + (up[j] ? valueOf(grid[j]) : 6);
      }
      return t;
    };
    const now = guess(s.grids[p], s.up[p]);
    const bestSwap = (id: number) =>
      pickBest(
        Array.from({ length: SLOTS }, (_, k) => k),
        (k) => -guess(s.grids[p].map((x, i) => (i === k ? id : x)), s.up[p].map((x, i) => (i === k ? true : x))),
        rand,
      );
    const gainOf = (id: number) => {
      const k = bestSwap(id);
      return now - guess(s.grids[p].map((x, i) => (i === k ? id : x)), s.up[p].map((x, i) => (i === k ? true : x)));
    };
    if (!s.drawn) {
      const top = s.discard[s.discard.length - 1];
      return top !== undefined && gainOf(top) >= 3 ? { type: "draw", from: "discard" } : { type: "draw", from: "pile" };
    }
    if (s.drawn.from === "discard" || gainOf(s.drawn.id) > 0) return { type: "swap", pos: bestSwap(s.drawn.id) };
    const hidden = s.up[p].map((x, k) => (x ? -1 : k)).filter((k) => k >= 0);
    return { type: "toss", flip: hidden.length ? hidden[Math.floor(rand() * hidden.length)] : -1 };
  },
});

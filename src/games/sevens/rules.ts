import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules, type GameResult } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { HIDDEN, hideHands } from "../../platform/kit/hide";

/**
 * 七並べ：7 から外へ、隣の数のカードを並べていく。パスは3回まで。
 * 4回目のパスをしないといけなくなったら失格（手札は全部場に並べる）。上がった順に順位が決まる
 */
export const RANKS = 13;
export const PASSES = 3;
export const card = (id: number) => cardOf(id, RANKS);
export const idOf = (suit: number, rank: number) => suit * RANKS + rank - 1;

export interface SevensState extends PartyBase {
  hands: number[][];
  /** 場に並んでいるカード（番号ごと） */
  table: boolean[];
  passes: number[];
  turn: number;
  /** 上がった順の席 */
  done: number[];
  /** 失格になった順の席 */
  out: number[];
  over: boolean;
  last: { seat: number; id: number | null; out: boolean } | null;
}
export type SevensAction = { type: "play"; id: number } | { type: "pass" };

/** 場の同じマークの隣の数があれば出せる */
export function canPlace(table: readonly boolean[], id: number): boolean {
  const c = card(id);
  if (table[id]) return false;
  return (c.rank > 1 && table[idOf(c.suit, c.rank - 1)]) || (c.rank < RANKS && table[idOf(c.suit, c.rank + 1)]);
}
export const playableOf = (s: SevensState, p: number) => s.hands[p].filter((id) => canPlace(s.table, id));
export const isActive = (s: SevensState, seat: number) => !s.done.includes(seat) && !s.out.includes(seat);
export function nextActive(s: SevensState, seat: number): number {
  for (let i = 1; i <= s.players; i++) {
    const n = (seat + i) % s.players;
    if (isActive(s, n)) return n;
  }
  return seat;
}

/** 順位の並び：上がった順、まだ残っている人、失格（後で失格した人が上） */
export const orderOf = (s: SevensState) => [
  ...s.done,
  ...Array.from({ length: s.players }, (_, i) => i).filter((i) => isActive(s, i)),
  ...[...s.out].reverse(),
];

/** 残りが1人以下になったら終わり */
function settle(s: SevensState, player: number): SevensState {
  const active = Array.from({ length: s.players }, (_, i) => i).filter((i) => isActive(s, i));
  if (active.length <= 1) return { ...s, over: true };
  return { ...s, turn: nextActive(s, player) };
}

export const rules = defineRules<SevensState, SevensAction, Record<string, never>>({
  id: "sevens",
  name: "七並べ",
  category: "classic",
  description: "7 から外へ、隣の数のカードを順番に並べていく。パスは3回まで。先に上がった人が上の順位",
  howToPlay: [
    "トランプ52枚を使います。7は最初から場に並んでいて、残りを全部配ります。",
    "自分の番に、場のカードの隣（たとえば 6 か 8）になるカードを1枚出します。出せるカードは光ります。",
    `パスは${PASSES}回までできます（出せるのに出さないのもパス）。ほかの人が出したいカードを止めておけます。`,
    `出せるカードがなく、パスも残っていないと失格。手札は全部場に並べられます（並べたカードの隣にも出せます）。`,
    "手札を全部出した順に上がり。残りが1人になったら終わりです。順位は上がった順、最後まで残った人、失格の人（後で失格した人が上）。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const deck = shuffledIds(RANKS * 4, seededRandom(seed)).filter((id) => card(id).rank !== 7);
    const hands = Array.from({ length: base.players }, (_, p) => deck.filter((_c, i) => i % base.players === p));
    const table = Array.from({ length: RANKS * 4 }, (_, id) => card(id).rank === 7);
    return { ...base, hands, table, passes: Array(base.players).fill(PASSES), turn: 0, done: [], out: [], over: false, last: null };
  },
  ...turnRules((s) => s.over, (s, a, player) => {
    if (a?.type === "pass") {
      if (s.passes[player] > 0) {
        return { ok: true, state: settle({ ...s, passes: s.passes.map((x, i) => (i === player ? x - 1 : x)), last: { seat: player, id: null, out: false } }, player) };
      }
      if (playableOf(s, player).length) return { ok: false, reason: "もうパスできません" };
      // パスが残っていないのに出せない：失格。手札を全部場に並べる
      const table = s.table.map((on, id) => on || s.hands[player].includes(id));
      const hands = s.hands.map((h, i) => (i === player ? [] : h));
      return { ok: true, state: settle({ ...s, table, hands, out: [...s.out, player], last: { seat: player, id: null, out: true } }, player) };
    }
    if (a?.type !== "play" || !playableOf(s, player).includes(a.id)) return { ok: false, reason: "そのカードは出せません" };
    const table = s.table.map((on, id) => on || id === a.id);
    const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => x !== a.id) : h));
    const done = hands[player].length ? s.done : [...s.done, player];
    return { ok: true, state: settle({ ...s, table, hands, done, last: { seat: player, id: a.id, out: false } }, player) };
  }),
  // ほかの人の手札は隠す
  view: (s, seat) => ({ ...s, hands: hideHands(s.hands, seat, HIDDEN) }),
  getResult: (s): GameResult | null => {
    if (!s.over) return null;
    const order = orderOf(s);
    const what = (i: number) => (s.done.includes(i) ? "上がり" : s.out.includes(i) ? "失格" : `残り${s.hands[i].length}枚`);
    return { winner: order[0], reason: "上がった順", details: order.map((i, k) => `${k + 1}位　${labelOf(s.names, i)}　${what(i)}`) };
  },
  // CPU：次のカードを自分が持っている方向を先に出す（ほかの人に道を開けない）。ときどき、わざとパス
  cpuAction: (s, p, seed) => {
    const options = playableOf(s, p);
    if (!options.length) return { type: "pass" };
    const mine = new Set(s.hands[p]);
    const score = (id: number) => {
      const c = card(id);
      const next = c.rank < 7 ? c.rank - 1 : c.rank + 1;
      return next < 1 || next > RANKS ? 1 : mine.has(idOf(c.suit, next)) ? 2 : -1;
    };
    const best = pickBest(options, score, seededRandom(seed));
    if (score(best) < 0 && s.passes[p] > 1 && seededRandom(seed + 1)() < 0.3) return { type: "pass" };
    return { type: "play", id: best };
  },
});

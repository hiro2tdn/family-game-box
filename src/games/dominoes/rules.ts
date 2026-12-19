import { pickBest } from "../../platform/kit/cpu";
import { shuffledIds } from "../../platform/kit/cards";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideHands } from "../../platform/kit/hide";

/**
 * ドミノ：0〜6 の目の牌28枚。場の列の左右のはしと同じ目の牌をつないでいく。
 * つなげる牌がなければ山から引く（山がなければパス）。最初に手の牌がなくなった人の勝ち。
 * だれもつなげなくなったら、手の牌の目の合計が少ない人の勝ち
 */
export const TILES: [number, number][] = [];
for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) TILES.push([a, b]);
/** 配る枚数（2人 7枚、3人 6枚、4人 5枚） */
export const handSize = (players: number) => 9 - players;

export type Side = "left" | "right";
export interface DominoesState extends PartyBase {
  hands: number[][];
  /** 山（後ろから引く） */
  stock: number[];
  /** 場の列（左から。それぞれ [左の目, 右の目] に向けて置いた牌） */
  line: { tile: number; pips: [number, number] }[];
  turn: number;
  /** 続けてパスした人数 */
  passes: number;
  over: boolean;
  last: { seat: number; kind: "play" | "draw" | "pass"; tile?: number } | null;
}
export type DominoesAction = { type: "play"; tile: number; side: Side } | { type: "draw" } | { type: "pass" };

export const pipsOf = (tile: number) => TILES[tile][0] + TILES[tile][1];
export const endsOf = (s: DominoesState): [number, number] | null => (s.line.length ? [s.line[0].pips[0], s.line[s.line.length - 1].pips[1]] : null);
/** その牌をそのはしにつなげるか */
export function fits(s: DominoesState, tile: number, side: Side): boolean {
  const ends = endsOf(s);
  if (!ends) return true;
  const end = side === "left" ? ends[0] : ends[1];
  return TILES[tile][0] === end || TILES[tile][1] === end;
}
export const playableOf = (s: DominoesState, seat: number) => s.hands[seat].filter((t) => fits(s, t, "left") || fits(s, t, "right"));

export const rules = defineRules<DominoesState, DominoesAction, Record<string, never>>({
  id: "dominoes",
  name: "ドミノ",
  category: "world",
  description: "場の列のはしと同じ目の牌をつないでいく。最初に手の牌がなくなった人の勝ち",
  howToPlay: [
    "0〜6 の目の牌が28枚。2人なら7枚、3人なら6枚、4人なら5枚ずつ配り、残りは山にします。",
    "最初の人は好きな牌を置きます。そのあとは、場の列の左か右のはしと同じ目の牌を、そのはしにつなぎます。",
    "つなげる牌がなければ、山から1枚引きます（つなげる牌が来るまで）。山もなければパスです。",
    "最初に手の牌がなくなった人の勝ち。だれもつなげなくなったら、手の牌の目の合計が少ない人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const deck = shuffledIds(TILES.length, seededRandom(seed));
    const n = handSize(base.players);
    const hands = Array.from({ length: base.players }, (_, p) => deck.slice(p * n, (p + 1) * n));
    return { ...base, hands, stock: deck.slice(base.players * n), line: [], turn: 0, passes: 0, over: false, last: null };
  },
  ...turnRules(
    (s) => s.over,
    (s, a, player) => {
      const can = playableOf(s, player);
      if (a?.type === "draw") {
        if (can.length) return { ok: false, reason: "つなげる牌があります" };
        if (!s.stock.length) return { ok: false, reason: "山がありません" };
        const tile = s.stock[s.stock.length - 1];
        return { ok: true, state: { ...s, stock: s.stock.slice(0, -1), hands: s.hands.map((h, i) => (i === player ? [...h, tile] : h)), last: { seat: player, kind: "draw" } } };
      }
      if (a?.type === "pass") {
        if (can.length || s.stock.length) return { ok: false, reason: "まだパスはできません" };
        const passes = s.passes + 1;
        const over = passes >= s.players;
        return { ok: true, state: { ...s, passes, over, turn: over ? s.turn : nextSeat(s, player), last: { seat: player, kind: "pass" } } };
      }
      if (a?.type !== "play" || !s.hands[player].includes(a.tile) || (a.side !== "left" && a.side !== "right") || !fits(s, a.tile, a.side))
        return { ok: false, reason: "その牌はそこにつなげません" };
      const [x, y] = TILES[a.tile];
      const ends = endsOf(s);
      let line = s.line;
      if (!ends) line = [{ tile: a.tile, pips: [x, y] }];
      else if (a.side === "left") line = [{ tile: a.tile, pips: x === ends[0] ? [y, x] : [x, y] }, ...line];
      else line = [...line, { tile: a.tile, pips: x === ends[1] ? [x, y] : [y, x] }];
      const hands = s.hands.map((h, i) => (i === player ? h.filter((t) => t !== a.tile) : h));
      const over = hands[player].length === 0;
      return { ok: true, state: { ...s, hands, line, passes: 0, over, turn: over ? s.turn : nextSeat(s, player), last: { seat: player, kind: "play", tile: a.tile } } };
    },
  ),
  // 山と、ほかの人の牌は隠す
  view: (s, seat) => ({ ...s, stock: hideAll(s.stock, HIDDEN), hands: hideHands(s.hands, seat, HIDDEN) }),
  getResult: (s) =>
    s.over
      ? rankResult(
          s.hands.map((h) => h.reduce((a, t) => a + pipsOf(t), 0)),
          (i) => labelOf(s.names, i),
          "目",
          s.hands.some((h) => h.length === 0) ? "手の牌がなくなりました（残りの目の合計）" : "だれもつなげません（残りの目の合計）",
          true,
        )
      : null,
  // CPU：目の大きい牌から出す（残すと損なので）
  cpuAction: (s, p, seed) => {
    const can = playableOf(s, p);
    if (!can.length) return s.stock.length ? { type: "draw" } : { type: "pass" };
    const rand = seededRandom(seed);
    const tile = pickBest(can, (t) => pipsOf(t) + rand(), rand);
    return { type: "play", tile, side: fits(s, tile, "left") ? "left" : "right" };
  },
});

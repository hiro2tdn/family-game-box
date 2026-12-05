import { cardOf, shuffledIds, sortHand, makeDeck } from "../../platform/kit/cards";
import { DUO_HOWTO, duoBase, duoRules, other, type DuoBase } from "../../platform/kit/duo";
import { pickBest } from "../../platform/kit/cpu";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * はたとり（バトルライン風）：5本のはたをはさんで、それぞれのはたの自分の側にカードを3まいずつ出す。
 * 両方3まいそろったら、役の強いほうがはたを取る。先に3本取った人の勝ち
 */
export const RANKS = 10;
export const SUITS_N = 4;
export const FLAGS = 5;
export const HAND = 6;
export const NEED = 3;
export const DECK = makeDeck(RANKS, SUITS_N);
export const card = (id: number) => cardOf(id, RANKS);

export interface FlagsState extends DuoBase {
  deck: number[];
  hands: number[][];
  /** lines[はた][席] = 出したカード */
  lines: number[][][];
  /** はたを取った席（まだなら -1） */
  owner: number[];
  /** 先に3まいそろえた席（同じ強さのときはこちらの勝ち） */
  firstFull: number[];
  turn: number;
  moves: number;
  last: { seat: number; flag: number; card: number | null } | null;
  winner: number | null;
}
export type FlagsAction = { type: "play"; card: number; flag: number } | { type: "pass" };

/** 役の名前（強い順のならびの番号） */
export const FORMS = ["ばらばら", "れんばん", "おなじマーク", "おなじ数", "マークのれんばん"];

/** 3まいの役（強さ）と合計。くらべるときは強さ→合計 */
export function formOf(ids: number[]): { form: number; sum: number } {
  const cs = ids.map(card);
  const ranks = cs.map((c) => c.rank).sort((a, b) => a - b);
  const sum = ranks.reduce((a, b) => a + b, 0);
  const flush = cs.every((c) => c.suit === cs[0].suit);
  const run = ranks[1] === ranks[0] + 1 && ranks[2] === ranks[1] + 1;
  const same = ranks[0] === ranks[2];
  return { form: flush && run ? 4 : same ? 3 : flush ? 2 : run ? 1 : 0, sum };
}
const power = (ids: number[]) => {
  const f = formOf(ids);
  return f.form * 100 + f.sum;
};

export const flagsOf = (s: FlagsState, seat: number) => s.owner.filter((o) => o === seat).length;
const open = (s: FlagsState, flag: number, seat: number) => s.owner[flag] < 0 && s.lines[flag][seat].length < NEED;

export function movesOf(s: FlagsState, seat: number): FlagsAction[] {
  const list: FlagsAction[] = [];
  for (const c of s.hands[seat]) for (let f = 0; f < FLAGS; f++) if (open(s, f, seat)) list.push({ type: "play", card: c, flag: f });
  return list.length ? list : [{ type: "pass" }];
}

function settle(s: FlagsState): FlagsState {
  const owner = s.owner.map((o, f) => {
    if (o >= 0) return o;
    const [a, b] = s.lines[f];
    if (a.length < NEED || b.length < NEED) return -1;
    const d = power(a) - power(b);
    return d > 0 ? 0 : d < 0 ? 1 : s.firstFull[f];
  });
  const st = { ...s, owner };
  let winner: number | null = null;
  if (flagsOf(st, 0) >= 3) winner = 0;
  else if (flagsOf(st, 1) >= 3) winner = 1;
  else if (owner.every((o) => o >= 0)) winner = flagsOf(st, 0) > flagsOf(st, 1) ? 0 : 1;
  else if (movesOf(st, 0)[0].type === "pass" && movesOf(st, 1)[0].type === "pass") {
    const d = flagsOf(st, 0) - flagsOf(st, 1);
    winner = d === 0 ? -1 : d > 0 ? 0 : 1;
  }
  return { ...st, winner };
}

function play(s: FlagsState, a: FlagsAction, seat: number): FlagsState {
  if (a.type === "pass") return settle({ ...s, turn: other(seat), moves: s.moves + 1, last: { seat, flag: -1, card: null } });
  const lines = s.lines.map((l, f) => (f === a.flag ? l.map((side, p) => (p === seat ? [...side, a.card] : side)) : l));
  const firstFull = s.firstFull.map((x, f) => (f === a.flag && x < 0 && lines[f][seat].length === NEED ? seat : x));
  const deck = [...s.deck];
  const hand = s.hands[seat].filter((c) => c !== a.card);
  if (deck.length) hand.push(deck.pop()!);
  const hands = s.hands.map((h, p) => (p === seat ? sortHand(hand, DECK) : h));
  return settle({ ...s, deck, hands, lines, firstFull, turn: other(seat), moves: s.moves + 1, last: { seat, flag: a.flag, card: a.card } });
}

/** CPU：出したあとのならびのよさ（そろいそうな役ほど高い）と、相手とのくらべ */
function cpuScore(s: FlagsState, seat: number, a: FlagsAction): number {
  if (a.type === "pass") return 0;
  const mine = [...s.lines[a.flag][seat], a.card];
  const theirs = s.lines[a.flag][other(seat)];
  const cs = mine.map(card);
  let v = 0;
  if (mine.length === NEED) {
    const p = power(mine);
    v += p / 10;
    if (theirs.length === NEED) v += p > power(theirs) ? 60 : -60;
  } else {
    const flush = cs.every((c) => c.suit === cs[0].suit);
    const ranks = cs.map((c) => c.rank).sort((x, y) => x - y);
    const near = ranks.every((r, i) => i === 0 || (r - ranks[i - 1] >= 1 && r - ranks[i - 1] <= 2));
    const same = ranks.every((r) => r === ranks[0]);
    v += (flush ? 8 : 0) + (near && mine.length > 1 ? 7 : 0) + (same && mine.length > 1 ? 9 : 0) + cs.reduce((n, c) => n + c.rank, 0) / 3;
    if (mine.length === 1) v -= 4;
  }
  return v;
}

export const rules = defineRules<FlagsState, FlagsAction, Record<string, never>>({
  id: "flags",
  name: "はたとり",
  ...duoRules(),
  description: "5本のはたの自分の側に、カードを3まいずつ出して役をつくる。役の強いほうがはたを取る。先に3本取った人の勝ち（2人で対戦。ひとりなら CPU と）",
  howToPlay: [
    `カードは4つのマーク×1〜${RANKS}。手札は${HAND}まい。自分の番に、手札を1まい、どれかのはたの自分の側に出して、山から1まいひきます。`,
    "はたの両側に3まいずつそろったら、役の強いほうがそのはたを取ります。",
    "役は強い順に：マークのれんばん（同じマークで 4・5・6 など）＞ おなじ数（7・7・7）＞ おなじマーク ＞ れんばん（マークはばらばら）＞ ばらばら。",
    "同じ役なら数の合計が大きいほうが勝ち。それも同じなら、先に3まいそろえたほうが勝ちです。",
    "先に3本のはたを取った人の勝ち。出せるところがないときはパスします。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, _players, names) => {
    const deck = shuffledIds(DECK.length, seededRandom(seed));
    const hands = [0, 1].map(() => sortHand(deck.splice(deck.length - HAND, HAND), DECK));
    return {
      ...duoBase(names),
      deck,
      hands,
      lines: Array.from({ length: FLAGS }, () => [[], []]),
      owner: Array(FLAGS).fill(-1),
      firstFull: Array(FLAGS).fill(-1),
      turn: 0,
      moves: 0,
      last: null,
      winner: null,
    };
  },
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (!a || (a.type !== "play" && a.type !== "pass")) return { ok: false, reason: "その操作はできません" };
    const ms = movesOf(s, player);
    if (a.type === "pass") {
      if (ms[0].type !== "pass") return { ok: false, reason: "出せるカードがあるときはパスできません" };
      return { ok: true, state: play(s, a, player) };
    }
    if (!ms.some((m) => m.type === "play" && m.card === a.card && m.flag === a.flag)) return { ok: false, reason: "そこには出せません" };
    return { ok: true, state: play(s, { type: "play", card: a.card, flag: a.flag }, player) };
  },
  getTurn: (s) => (s.winner !== null ? -1 : s.turn),
  getResult: (s) =>
    s.winner === null
      ? null
      : s.winner === -1
        ? { winner: null, reason: "取ったはたの数が同じ" }
        : { winner: s.winner, reason: `${labelOf(s.names, s.winner)}がはたを${flagsOf(s, s.winner)}本取った` },
  cpuAction: (s, p, seed) => pickBest(movesOf(s, p), (a) => cpuScore(s, p, a), seededRandom(seed)),
});

import { labelOf, partlyChosen, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { hideSeed } from "../../platform/kit/hide";

/**
 * 洞くつ探検（3〜4人）：洞くつのカードを1枚ずつめくって奥へ進む。宝石のカードは中にいる人で等分し、余りは道に残る。
 * カードをめくるたびに、中にいる人はみんな同時に「進む／戻る」を選ぶ。戻った人は持っている宝石を持ち帰り、道に残った宝石を戻った人で等分する。
 * 同じ種類のわなが2回出たら、中にいる人は持っている宝石を全部なくして探検は終わり（そのわなは1枚へる）。全員戻っても終わり。
 * 探検を5回やって、持ち帰った宝石が多い人の勝ち
 */
export const EXPEDITIONS = 5;
export const GEMS = [1, 2, 3, 4, 5, 5, 7, 7, 9, 11, 11, 13, 14, 15, 17];
export const TRAP_KINDS = 5;
export const TRAP_COPIES = 3;
export const TRAP_NAMES = ["落石", "ヘビ", "火の玉", "クモ", "鉄砲水"];
/** カード：プラスは宝石の数、マイナスはわな（-1〜-5） */
export type Card = number;
export const trapOf = (c: Card) => (c < 0 ? -c - 1 : -1);

export interface CaveState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  expedition: number;
  /** この探検の山札（めくる順） */
  deck: Card[];
  /** めくった枚数（deck の先頭から） */
  at: number;
  inCave: boolean[];
  /** 洞くつの中で持っている宝石 */
  carried: number[];
  /** 持ち帰った宝石 */
  bank: number[];
  /** 道に残っている宝石 */
  floor: number;
  /** なくなったわな（種類ごとの枚数） */
  removed: number[];
  picks: ("go" | "back" | null)[];
  /** 前のできごと（画面のひとこと） */
  last: { expedition: number; step: number; back: number[]; share: number; end: null | "trap" | "all" | "deck"; trap: number; path?: Card[] } | null;
}
export type CaveAction = { type: "choose"; go: boolean; expedition: number; step: number };

export const isOver = (s: CaveState) => s.expedition >= EXPEDITIONS;
export const pathOf = (s: CaveState) => s.deck.slice(0, s.at);

function deckOf(seed: number, expedition: number, removed: number[]): Card[] {
  const traps = removed.flatMap((r, k) => Array<Card>(TRAP_COPIES - r).fill(-k - 1));
  return shuffled([...GEMS, ...traps], seededRandom(mixSeed(seed, 100 + expedition)));
}

/** 次のカードをめくる（わなが2回目なら探検を終える） */
function reveal(s: CaveState): CaveState {
  if (s.at >= s.deck.length) return endExpedition(s, "deck", -1);
  const card = s.deck[s.at];
  const path = pathOf(s);
  const next = { ...s, at: s.at + 1, picks: s.picks.map(() => null) };
  if (card < 0) {
    if (path.includes(card)) {
      const lost = { ...next, carried: next.carried.map((c, i) => (s.inCave[i] ? 0 : c)) };
      const removed = s.removed.map((r, k) => (k === trapOf(card) ? r + 1 : r));
      return endExpedition({ ...lost, removed }, "trap", trapOf(card));
    }
    return next;
  }
  const k = s.inCave.filter(Boolean).length;
  const each = Math.floor(card / k);
  return { ...next, carried: next.carried.map((c, i) => (s.inCave[i] ? c + each : c)), floor: s.floor + (card % k) };
}

function startExpedition(s: CaveState, expedition: number): CaveState {
  if (expedition >= EXPEDITIONS) return { ...s, expedition, picks: s.picks.map(() => null) };
  const fresh: CaveState = {
    ...s,
    expedition,
    deck: deckOf(s.seed, expedition, s.removed),
    at: 0,
    inCave: s.inCave.map(() => true),
    carried: s.carried.map(() => 0),
    floor: 0,
    picks: s.picks.map(() => null),
  };
  return reveal(fresh);
}

function endExpedition(s: CaveState, end: "trap" | "all" | "deck", trap: number): CaveState {
  // 山札が終わったときは、中にいる人も持ち帰る
  const bank = end === "deck" ? s.bank.map((b, i) => b + (s.inCave[i] ? s.carried[i] : 0)) : s.bank;
  const last = { expedition: s.expedition, step: s.at, back: s.last?.expedition === s.expedition && s.last.step >= s.at - 1 ? s.last.back : [], share: s.last?.expedition === s.expedition && s.last.step >= s.at - 1 ? s.last.share : 0, end, trap, path: pathOf(s) };
  return startExpedition({ ...s, bank, last }, s.expedition + 1);
}

export const rules = defineRules<CaveState, CaveAction, Record<string, never>>({
  id: "cave",
  name: "洞くつ探検",
  category: "mind",
  description: "奥へ進むほど宝石が増えるが、同じわなが2回出たら全部なくす。みんな同時に「進む／戻る」を決める",
  howToPlay: [
    "洞くつのカードを1枚ずつめくって奥へ進みます。宝石のカードは、中にいる人で同じ数ずつ分け、余りは道に残ります。",
    "カードをめくるたびに、中にいる人はみんな同時に「進む」か「戻る」を選びます。",
    "戻った人は、持っている宝石を持ち帰ります。道に残った宝石も、戻った人で同じ数ずつ分けます。",
    "同じ種類のわなが2回出たら、中にいる人は持っている宝石を全部なくして、その探検は終わり。全員戻っても終わりです。",
    `探検を${EXPEDITIONS}回やって、持ち帰った宝石が多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, 3);
    const n = base.players;
    const s0: CaveState = {
      ...base,
      seed,
      expedition: 0,
      deck: [],
      at: 0,
      inCave: Array(n).fill(true),
      carried: Array(n).fill(0),
      bank: Array(n).fill(0),
      floor: 0,
      removed: Array(TRAP_KINDS).fill(0),
      picks: Array(n).fill(null),
      last: null,
    };
    return startExpedition(s0, 0);
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type !== "choose" || typeof a.go !== "boolean" || a.expedition !== s.expedition || a.step !== s.at) return { ok: false, reason: "その操作はできません" };
    if (!s.inCave[player]) return { ok: false, reason: "もう戻っています" };
    if (s.picks[player] !== null) return { ok: false, reason: "もう選びました" };
    const picks = s.picks.map((p, i) => (i === player ? (a.go ? "go" : "back") : p));
    if (s.inCave.some((c, i) => c && picks[i] === null)) return { ok: true, state: { ...s, picks } };
    // 中にいる全員が選んだ：戻る人が宝石を持ち帰る
    const back = picks.flatMap((p, i) => (s.inCave[i] && p === "back" ? [i] : []));
    const share = back.length ? Math.floor(s.floor / back.length) : 0;
    const bank = s.bank.map((b, i) => (back.includes(i) ? b + s.carried[i] + share : b));
    const after: CaveState = {
      ...s,
      picks,
      bank,
      carried: s.carried.map((c, i) => (back.includes(i) ? 0 : c)),
      floor: back.length ? s.floor % back.length : s.floor,
      inCave: s.inCave.map((c, i) => c && !back.includes(i)),
      last: { expedition: s.expedition, step: s.at, back, share, end: null, trap: -1 },
    };
    if (!after.inCave.some(Boolean)) return { ok: true, state: endExpedition(after, "all", -1) };
    return { ok: true, state: reveal(after) };
  },
  getTurn: () => -1,
  // 「進む／戻る」は、中にいるみんなが選ぶまでサーバーが預かる
  secretChoices: (s) => !isOver(s) && partlyChosen(s.inCave.flatMap((c, i) => (c ? [s.picks[i] !== null] : []))),
  getActors: (s) => (isOver(s) ? [] : s.inCave.flatMap((c, i) => (c && s.picks[i] === null ? [i] : []))),
  // まだめくっていない山札は隠す（0 はどのカードでもない）
  view: (s) => ({ ...hideSeed(s), deck: s.deck.map((c, i) => (i < s.at ? c : 0)) }),
  getResult: (s) => (isOver(s) ? rankResult(s.bank, (i) => labelOf(s.names, i), "個", "持ち帰った宝石") : null),
  // CPU（テスト用）：わなが多く出ているほど、持っている宝石が多いほど戻りやすい
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const traps = pathOf(s).filter((c) => c < 0).length;
    const risk = traps * 0.18 + s.carried[p] * 0.02 + (s.floor > 3 ? 0.1 : 0);
    return { type: "choose", go: rand() > risk, expedition: s.expedition, step: s.at };
  },
});

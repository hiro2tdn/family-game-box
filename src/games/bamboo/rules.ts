import { pick, pickBest } from "../../platform/kit/cpu";
import { DUO_HOWTO, duoBase, duoRules, other, slips, type DuoBase } from "../../platform/kit/duo";
import { HIDDEN, hideAll, hideSeed } from "../../platform/kit/hide";
import { labelOf } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { COPIES, countsOf, isWin, KINDS, scoreOf, waitsOf, type Score } from "./hand";

/**
 * バンブー麻雀（2人）：竹の牌（1〜9 が4枚ずつの36枚）だけの麻雀。どのあがりも清一色なので、点が大きい。
 * ポン・チー・カンはない。親は1局ごとに交代し、ROUNDS 局で点の多い人の勝ち。だれかの点がなくなったら、そこで終わり
 */
export const ROUNDS = 6;
export const START = 100000;
const HAND = 13;

export interface Discard {
  tile: number;
  riichi: boolean;
}
export interface RoundEnd {
  /** あがった席（流局は null） */
  winner: number | null;
  tsumo: boolean;
  /** あがり牌 */
  tile: number | null;
  score: Score | null;
}
export interface BambooState extends DuoBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 待ちのヒントを出すか */
  hints: boolean;
  /** 今の局（0から）。親は局ごとに交代 */
  round: number;
  dealer: number;
  points: number[];
  /** 山（後ろから引く） */
  wall: number[];
  /** 席ごとの手牌（引いた牌を除く。小さい順） */
  hands: number[][];
  /** 番の人が今引いた牌 */
  drawn: number | null;
  discards: Discard[][];
  riichi: boolean[];
  doubleRiichi: boolean[];
  /** 一発がまだ付くか */
  ippatsu: boolean[];
  /** あがり牌を見送った（次に自分が捨てるまでロンできない。リーチ中はその局の終わりまで） */
  missed: boolean[];
  turn: number;
  /** discard：捨てる／ron：相手の捨て牌でロンするか決める／end：局の終わり（みんなが「次へ」を押すまで） */
  phase: "discard" | "ron" | "end";
  end: RoundEnd | null;
  ready: boolean[];
  over: boolean;
  /** 操作の数（画面で選んだ牌を戻すのに使う） */
  moves: number;
}
export type BambooAction = { type: "discard"; tile: number; riichi: boolean } | { type: "tsumo" } | { type: "ron" } | { type: "pass" } | { type: "next" };
export interface BambooOptions {
  hints: boolean;
}

const sorted = (tiles: readonly number[]) => [...tiles].sort((a, b) => a - b);
const setAt = <T>(list: readonly T[], i: number, v: T): T[] => list.map((x, k) => (k === i ? v : x));
const without = (tiles: readonly number[], t: number): number[] => {
  const at = tiles.indexOf(t);
  return tiles.filter((_, i) => i !== at);
};

/** 手牌と引いた牌の14枚から tile を捨てたあとの13枚 */
export const afterDiscard = (s: BambooState, seat: number, tile: number): number[] => sorted(without([...s.hands[seat], s.drawn!], tile));
/** フリテンか（自分の捨て牌に待ちがある・あがり牌を見送った）。フリテンの間はロンできない */
export const isFuriten = (s: BambooState, seat: number, waits: readonly number[]): boolean =>
  s.missed[seat] || s.discards[seat].some((d) => waits.includes(d.tile));
export const canTsumo = (s: BambooState, seat: number): boolean =>
  s.phase === "discard" && s.turn === seat && s.drawn !== null && isWin([...s.hands[seat], s.drawn]);
/** tile を捨ててリーチできるか（テンパイになり、自分がもう1回は引けるとき） */
export const canRiichiWith = (s: BambooState, seat: number, tile: number): boolean =>
  s.phase === "discard" && s.turn === seat && !s.riichi[seat] && s.wall.length >= 2 && waitsOf(afterDiscard(s, seat, tile)).length > 0;

const lastDiscard = (s: BambooState, seat: number): number | null => s.discards[seat].at(-1)?.tile ?? null;

function drawTile(s: BambooState, seat: number): BambooState {
  const wall = [...s.wall];
  const drawn = wall.pop()!;
  return { ...s, wall, drawn, turn: seat, phase: "discard" };
}

function deal(s: BambooState, round: number): BambooState {
  const wall = shuffled(KINDS.flatMap((t) => Array<number>(COPIES).fill(t)), seededRandom(mixSeed(s.seed, round)));
  const hands = [0, 1].map(() => sorted(wall.splice(wall.length - HAND, HAND)));
  const dealer = round % 2;
  const no = [false, false];
  return drawTile(
    { ...s, round, dealer, wall, hands, discards: [[], []], riichi: no, doubleRiichi: no, ippatsu: no, missed: no, end: null, ready: no },
    dealer,
  );
}

const finish = (s: BambooState, end: RoundEnd, points = s.points): BambooState => ({ ...s, points, end, phase: "end", ready: [false, false] });

function win(s: BambooState, seat: number, tsumo: boolean): BambooState {
  const tile = tsumo ? s.drawn! : lastDiscard(s, other(seat))!;
  const score = scoreOf(
    s.hands[seat],
    tile,
    {
      tsumo,
      riichi: s.riichi[seat],
      doubleRiichi: s.doubleRiichi[seat],
      ippatsu: s.ippatsu[seat],
      last: s.wall.length === 0,
      first: tsumo && s.discards[seat].length === 0 ? (seat === s.dealer ? "dealer" : "other") : null,
    },
    seat === s.dealer,
  )!;
  return finish(
    s,
    { winner: seat, tsumo, tile, score },
    s.points.map((p, i) => (i === seat ? p + score.points : p - score.points)),
  );
}

/** 捨て牌のあと、ロンされなかったので seat が引く。山がなければ流局 */
const goOn = (s: BambooState, seat: number): BambooState =>
  s.wall.length === 0 ? finish({ ...s, turn: seat }, { winner: null, tsumo: false, tile: null, score: null }) : drawTile(s, seat);

function discard(s: BambooState, seat: number, tile: number, riichi: boolean): BambooState {
  const next = other(seat);
  const st: BambooState = {
    ...s,
    hands: setAt(s.hands, seat, afterDiscard(s, seat, tile)),
    drawn: null,
    discards: setAt(s.discards, seat, [...s.discards[seat], { tile, riichi }]),
    riichi: setAt(s.riichi, seat, s.riichi[seat] || riichi),
    doubleRiichi: setAt(s.doubleRiichi, seat, s.doubleRiichi[seat] || (riichi && s.discards[seat].length === 0)),
    ippatsu: setAt(s.ippatsu, seat, riichi),
    missed: setAt(s.missed, seat, s.riichi[seat] && s.missed[seat]),
    turn: next,
  };
  const waits = waitsOf(st.hands[next]);
  return waits.includes(tile) && !isFuriten(st, next, waits) ? { ...st, phase: "ron" } : goOn(st, next);
}

const actorsOf = (s: BambooState): number[] => (s.over ? [] : s.phase === "end" ? [0, 1].filter((p) => !s.ready[p]) : [s.turn]);

/** CPU：13枚の手のよさ（left は、まだ見えていない牌の枚数） */
function handValue(hand: number[], left: number[], memo: Map<string, number[]>): number {
  const waits = (h: number[]) => {
    const key = h.join("");
    let w = memo.get(key);
    if (!w) memo.set(key, (w = waitsOf(h)));
    return w;
  };
  const outs = (h: number[]) => waits(h).reduce((n, t) => n + left[t], 0);
  if (waits(hand).length > 0) return 1000 + outs(hand) * 100;
  // 1枚引いて、一番広いテンパイになるときの待ちの枚数
  let v = 0;
  for (const t of KINDS) {
    if (left[t] <= 0) continue;
    const full = sorted([...hand, t]);
    v += left[t] * Math.max(...[...new Set(full)].map((d) => outs(without(full, d))));
  }
  if (v > 0) return v;
  // まだ遠い：近くの牌とつながっているほどよい
  const c = countsOf(hand);
  return hand.reduce((n, t) => n + (c[t] - 1) * 2 + (c[t - 1] || 0) + (c[t + 1] || 0), 0) / 1000;
}

function cpuDiscard(s: BambooState, me: number, level: number, rand: () => number): BambooAction {
  const tiles = [...new Set([...s.hands[me], s.drawn!])];
  const them = other(me);
  // 自分に見えている牌だけで数える（相手の手牌と山は見ない）
  const seen = countsOf([...s.hands[me], s.drawn!, ...s.discards.flat().map((d) => d.tile)]);
  const left = seen.map((n) => COPIES - n);
  const memo = new Map<string, number[]>();
  const safe = new Set(s.discards[them].map((d) => d.tile));
  const tile = pickBest(
    tiles,
    (t) => {
      const hand = afterDiscard(s, me, t);
      const waits = waitsOf(hand);
      let v = handValue(hand, left, memo);
      if (level === 2) {
        // 強い：フリテンになる待ちは低く見る（ツモでしかあがれない）。相手のリーチには、テンパイでなければ通る牌を選ぶ
        const furiten = waits.some((w) => w === t || s.discards[me].some((d) => d.tile === w));
        // テンパイなら、待ちの枚数だけでなく、あがったときの点も数える
        if (waits.length > 0) {
          const ctx = { tsumo: false, riichi: true, doubleRiichi: false, ippatsu: false, last: false, first: null };
          v = 1000 + waits.reduce((n, w) => n + left[w] * scoreOf(hand, w, ctx, false)!.points, 0) / (furiten ? 240 : 120);
        }
        if (s.riichi[them] && waits.length === 0 && safe.has(t)) v += 500;
      }
      return v;
    },
    rand,
  );
  return { type: "discard", tile, riichi: canRiichiWith(s, me, tile) && (level > 0 || rand() < 0.5) };
}

export const rules = defineRules<BambooState, BambooAction, BambooOptions>({
  id: "bamboo",
  name: "バンブー麻雀",
  ...duoRules(),
  category: "cards",
  description: "竹の牌だけで遊ぶ麻雀。どのあがりも大きな点になる。待ちを見のがさず、相手より多くの点を集めよう",
  howToPlay: [
    "使うのは竹の牌（1〜9 が4枚ずつの36枚）だけ。手牌は13枚で、番が来ると1枚引くので、いらない牌を1枚捨てます。",
    "「3枚組を4つ＋同じ牌2枚」の14枚がそろったらあがり。3枚組は、2・3・4 のような続きの数か、5・5・5 のような同じ牌です。同じ牌2枚を7組（七対子）でもあがれます。",
    "自分で引いてあがるのが「ツモ」、相手の捨て牌であがるのが「ロン」。あがれるときだけボタンが押せます。ポン・チー・カンはありません。",
    "あと1枚であがれるときは「リーチ」ができます。点が上がりますが、そのあとは引いた牌をそのまま捨てます。",
    "自分が捨てたことのある牌が待ちに入っているとき（フリテン）は、ロンできません。ツモならあがれます。",
    "どのあがりも清一色（6翻）が付くので、12000点からの大きな点になります。親のあがりは1.5倍です。だれもあがらずに山がなくなったら流局で、点は動きません。",
    "「待ちのヒント」を「あり」にすると、捨てればテンパイ（あと1枚であがり）になる牌に黄色い丸が付き、選ぶと待ちの牌がわかります。",
    `持ち点は${START}点。親は1局ごとに交代し、全部で${ROUNDS}局遊んで点の多い人の勝ち。だれかの点が0点以下になったら、そこで終わりです。`,
    DUO_HOWTO,
  ],
  defaultOptions: { hints: true },
  createInitialState: (o, seed, _players, names) => {
    const no = [false, false];
    const base: BambooState = {
      ...duoBase(names), seed, hints: o?.hints !== false, round: 0, dealer: 0, points: [START, START], wall: [], hands: [[], []], drawn: null,
      discards: [[], []], riichi: no, doubleRiichi: no, ippatsu: no, missed: no, turn: 0, phase: "discard", end: null, ready: no, over: false, moves: 0,
    };
    return deal(base, 0);
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (!actorsOf(s).includes(player)) return { ok: false, reason: "まだ番ではありません" };
    const st = { ...s, moves: s.moves + 1 };
    const bad = { ok: false, reason: "その操作はできません" } as const;
    if (s.phase === "end") {
      if (a?.type !== "next") return bad;
      const ready = setAt(s.ready, player, true);
      if (!ready.every(Boolean)) return { ok: true, state: { ...st, ready } };
      if (s.round + 1 >= ROUNDS || s.points.some((p) => p <= 0)) return { ok: true, state: { ...st, ready, over: true } };
      return { ok: true, state: deal(st, s.round + 1) };
    }
    if (s.phase === "ron") {
      if (a?.type === "ron") return { ok: true, state: win(st, player, false) };
      if (a?.type === "pass") return { ok: true, state: goOn({ ...st, missed: setAt(s.missed, player, true) }, player) };
      return bad;
    }
    if (a?.type === "tsumo") return canTsumo(s, player) ? { ok: true, state: win(st, player, true) } : { ok: false, reason: "まだあがれません" };
    if (a?.type !== "discard" || typeof a.riichi !== "boolean" || !(a.tile === s.drawn || s.hands[player].includes(a.tile))) return bad;
    if (s.riichi[player] && a.tile !== s.drawn) return { ok: false, reason: "リーチのあとは、引いた牌を捨てます" };
    if (a.riichi && !canRiichiWith(s, player, a.tile)) return { ok: false, reason: "その牌ではリーチできません" };
    return { ok: true, state: discard(st, player, a.tile, a.riichi) };
  },
  getTurn: (s) => (s.over || s.phase === "end" ? -1 : s.turn),
  getActors: actorsOf,
  // 山と相手の手牌を隠す。局が終わったら手牌は見せる（山は隠したまま）
  view: (s, seat) => {
    const v: BambooState = { ...hideSeed(s), wall: hideAll(s.wall, HIDDEN) };
    if (s.phase === "end") return v;
    v.hands = s.hands.map((h, p) => (p === seat ? h : hideAll(h, HIDDEN)));
    // 見送ったこと（＝その牌を待っていたこと）も、相手には知らせない
    v.missed = s.missed.map((m, p) => p === seat && m);
    if (s.turn === seat) return v;
    if (s.drawn !== null) v.drawn = HIDDEN;
    // 相手がロンできて迷っていることは知らせない（ふつうに1枚引いたように見せる）
    if (s.phase === "ron" && s.wall.length > 0) return { ...v, phase: "discard", drawn: HIDDEN, wall: v.wall.slice(1) };
    return v;
  },
  getResult: (s) => (s.over ? rankResult(s.points, (i) => labelOf(s.names, i), "点", s.points.some((p) => p <= 0) ? "持ち点がなくなった" : "持ち点") : null),
  cpuAction: (s, me, seed, level = 1) => {
    if (s.phase === "end") return { type: "next" };
    if (s.phase === "ron") return { type: "ron" };
    if (canTsumo(s, me)) return { type: "tsumo" };
    if (s.riichi[me]) return { type: "discard", tile: s.drawn!, riichi: false };
    const rand = seededRandom(seed);
    // 運の大きいゲームで差が出にくいので、普通もときどき（15%）適当な牌を捨てる
    if (slips(level, rand) || (level === 1 && rand() < 0.15)) return { type: "discard", tile: pick([...s.hands[me], s.drawn!], rand), riichi: false };
    return cpuDiscard(s, me, level, rand);
  },
});

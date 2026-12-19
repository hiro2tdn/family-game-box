import { pickBest } from "../../platform/kit/cpu";
import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { HIDDEN, hideAll, hideHands, hideSeed } from "../../platform/kit/hide";

/**
 * 大富豪：トランプ52枚＋ジョーカー1枚を全部配り、前の人より強いカードを同じ枚数で出していく。
 * 強さは 3 < 4 < … < 13 < 1 < 2 < ジョーカー。8切り・革命あり。3回戦って、上がった順位の点の合計で競う。
 * 2回目からは、前の回の大富豪と大貧民（4人なら富豪と貧民も）がカードを交換してから始める
 */
export const RANKS = 13;
export const JOKER = 52;
export const ROUNDS = 3;
export const isJoker = (id: number) => id === JOKER;
export const card = (id: number) => cardOf(id, RANKS);
export const rankOf = (id: number) => (isJoker(id) ? 0 : card(id).rank);
/** ふつうの強さ（3 が 0、2 が 12、ジョーカー 13） */
export const powerOf = (rank: number) => (rank === 0 ? 13 : (rank + 10) % 13);
/** 最初に出す人が持っているカード（★の3） */
export const FIRST_CARD = 2;

/** 場のカード（数は、ジョーカーを入れたときに何の数として出したか。ジョーカー1枚だけなら 0） */
export interface Played {
  seat: number;
  ids: number[];
  rank: number;
}
export interface ClimbState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 何回目か（0 から） */
  round: number;
  hands: number[][];
  top: Played | null;
  /** 場が流れるまでに、続けてパスした人の数 */
  passCount: number;
  turn: number;
  revolution: boolean;
  /** この回で上がった順の席 */
  finished: number[];
  /** これまでの点（大富豪ほど多い） */
  points: number[];
  /** この回の始めの交換（なければ空） */
  swaps: { from: number; to: number; ids: number[] }[];
  over: boolean;
  last: { seat: number; ids: number[] | null; cleared: "pass" | "eight" | null; revolution: boolean } | null;
}
export type ClimbAction = { type: "play"; ids: number[] } | { type: "pass" };

/** 上がった順位の呼び名（3人：大富豪・平民・大貧民、4人：大富豪・富豪・貧民・大貧民） */
export const titlesOf = (players: number) => (players === 3 ? ["大富豪", "平民", "大貧民"] : ["大富豪", "富豪", "貧民", "大貧民"]);
/** 順位ごとの点 */
export const pointsFor = (players: number, place: number) => players - 1 - place;

/** 出そうとしているカードが何の数か（同じ数＋ジョーカー。ジョーカーだけなら 0。そろっていなければ null） */
export function rankOfPlay(ids: readonly number[]): number | null {
  const ranks = [...new Set(ids.filter((id) => !isJoker(id)).map(rankOf))];
  if (ranks.length > 1) return null;
  return ranks[0] ?? 0;
}

/** a が b より強いか（革命中は逆。ジョーカー1枚はいつも一番強い） */
export function beats(a: number, b: number, revolution: boolean): boolean {
  if (a === 0) return b !== 0;
  if (b === 0) return false;
  return revolution ? powerOf(a) < powerOf(b) : powerOf(a) > powerOf(b);
}

export const isActive = (s: ClimbState, seat: number) => !s.finished.includes(seat);
/** seat の次の、まだ上がっていない人 */
export function nextActive(s: ClimbState, seat: number): number {
  for (let i = 1; i <= s.players; i++) {
    const n = (seat + i) % s.players;
    if (isActive(s, n)) return n;
  }
  return seat;
}

/** 出せるか */
export function canPlay(s: ClimbState, p: number, ids: number[]): boolean {
  if (!ids.length || new Set(ids).size !== ids.length || !ids.every((id) => s.hands[p].includes(id))) return false;
  const rank = rankOfPlay(ids);
  if (rank === null) return false;
  if (!s.top) return true;
  return ids.length === s.top.ids.length && beats(rank, s.top.rank, s.revolution);
}

/** 出せる組（数ごと・枚数ごと。ジョーカーは足りない分に使う） */
export function optionsOf(s: ClimbState, p: number): number[][] {
  const out: number[][] = [];
  const hand = s.hands[p];
  const joker = hand.filter(isJoker);
  for (let r = 1; r <= RANKS; r++) {
    const same = hand.filter((id) => rankOf(id) === r && !isJoker(id));
    if (!same.length) continue;
    for (let n = 1; n <= same.length; n++) {
      const ids = same.slice(0, n);
      if (canPlay(s, p, ids)) out.push(ids);
      if (joker.length && canPlay(s, p, [...ids, ...joker])) out.push([...ids, ...joker]);
    }
  }
  if (joker.length && canPlay(s, p, joker)) out.push(joker);
  return out;
}

/** 新しい回：配って、前の回の順位でカードを交換する。最初の回は★の3を持つ人から、あとは大貧民から */
function deal(s: Omit<ClimbState, "hands" | "turn" | "swaps">, order: number[] | null): ClimbState {
  const deck = shuffledIds(RANKS * 4 + 1, seededRandom(mixSeed(s.seed, s.round)));
  const hands: number[][] = Array.from({ length: s.players }, () => []);
  deck.forEach((id, i) => hands[i % s.players].push(id));
  const swaps: ClimbState["swaps"] = [];
  if (order) {
    // 下の人は一番強いカードを、上の人は一番弱いカードを渡す（大富豪⇔大貧民は2枚、富豪⇔貧民は1枚）
    const strongFirst = (h: number[]) => [...h].sort((a, b) => powerOf(rankOf(b)) - powerOf(rankOf(a)) || a - b);
    const pairs: [number, number, number][] = [[order[0], order[order.length - 1], 2]];
    if (s.players === 4) pairs.push([order[1], order[2], 1]);
    for (const [rich, poor, n] of pairs) {
      const up = strongFirst(hands[poor]).slice(0, n);
      const down = strongFirst(hands[rich]).reverse().slice(0, n);
      hands[poor] = hands[poor].filter((id) => !up.includes(id)).concat(down);
      hands[rich] = hands[rich].filter((id) => !down.includes(id)).concat(up);
      swaps.push({ from: poor, to: rich, ids: up }, { from: rich, to: poor, ids: down });
    }
  }
  const turn = order ? order[order.length - 1] : hands.findIndex((h) => h.includes(FIRST_CARD));
  return { ...s, hands, turn, swaps };
}

/** 上がった人を入れる。残りが1人になったらその回は終わり：点を足して、次の回（最後の回なら終わり） */
function finish(s: ClimbState, seat: number): ClimbState {
  const finished = [...s.finished, seat];
  if (finished.length < s.players - 1) return { ...s, finished };
  const order = [...finished, ...Array.from({ length: s.players }, (_, i) => i).filter((i) => !finished.includes(i))];
  const points = s.points.map((p, i) => p + pointsFor(s.players, order.indexOf(i)));
  if (s.round + 1 >= ROUNDS) return { ...s, finished: order, points, over: true };
  return deal({ ...s, round: s.round + 1, finished: [], points, top: null, passCount: 0, revolution: false, over: false, last: s.last }, order);
}

export const rules = defineRules<ClimbState, ClimbAction, Record<string, never>>({
  id: "climb",
  name: "大富豪",
  category: "classic",
  description: "前の人より強いカードを同じ枚数で出していき、手札を早くなくす。8切り・革命あり。3回戦って順位の点で競う",
  howToPlay: [
    "トランプ52枚とジョーカー1枚を、全部配ります。",
    "強さは 3 が一番弱く、4、5 … 13、1、2 の順に強くなり、ジョーカーが一番強いです。",
    "場に何もないときは、同じ数のカードを何枚でも出せます。ジョーカーは好きな数の代わりに使えます。",
    "場にカードがあるときは、同じ枚数で、もっと強い数を出します。出せない・出したくないときはパス。ほかのみんながパスしたら場が流れ、最後に出した人が次を好きに出せます。",
    "8切り：8を出すと、その場で場が流れて、出した人がもう一度好きに出せます。",
    "革命：同じ数を4枚（ジョーカーを入れても）出すと、強さが逆になります。もう一度革命が起きると元に戻ります。",
    "上がった順に、大富豪・富豪・貧民・大貧民（3人なら大富豪・平民・大貧民）。1回目は★の3を持つ人から始めます。",
    "2回目からは、大貧民が一番強いカード2枚を大富豪に渡し、大富豪は一番弱いカード2枚を大貧民に渡します（4人なら富豪と貧民も1枚ずつ）。交換は自動です。最初に出すのは大貧民です。",
    `${ROUNDS}回戦って、点（大富豪 ${pointsFor(4, 0)}点 … 大貧民 0点。3人なら大富豪 2点）の合計が一番多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, 3);
    return deal(
      { ...base, seed, round: 0, top: null, passCount: 0, revolution: false, finished: [], points: Array(base.players).fill(0), over: false, last: null },
      null,
    );
  },
  ...turnRules((s) => s.over, (s, a, player) => {
    if (a?.type === "pass") {
      if (!s.top) return { ok: false, reason: "場にカードがないときは、何か出してね" };
      const passCount = s.passCount + 1;
      // 出した人以外の、まだ上がっていない人がみんなパスしたら、場が流れる
      const need = s.players - s.finished.length - (isActive(s, s.top.seat) ? 1 : 0);
      if (passCount >= need) {
        const lead = isActive(s, s.top.seat) ? s.top.seat : nextActive(s, s.top.seat);
        return { ok: true, state: { ...s, top: null, passCount: 0, turn: lead, swaps: [], last: { seat: player, ids: null, cleared: "pass", revolution: false } } };
      }
      return { ok: true, state: { ...s, passCount, turn: nextActive(s, player), swaps: [], last: { seat: player, ids: null, cleared: null, revolution: false } } };
    }
    if (a?.type !== "play" || !Array.isArray(a.ids) || !canPlay(s, player, a.ids)) return { ok: false, reason: "そのカードは出せません" };
    const rank = rankOfPlay(a.ids)!;
    const hands = s.hands.map((h, i) => (i === player ? h.filter((x) => !a.ids.includes(x)) : h));
    const flip = a.ids.length >= 4;
    const eight = rank === 8;
    let next: ClimbState = {
      ...s,
      hands,
      top: { seat: player, ids: a.ids, rank },
      passCount: 0,
      revolution: flip ? !s.revolution : s.revolution,
      swaps: [],
      last: { seat: player, ids: a.ids, cleared: eight ? "eight" : null, revolution: flip },
    };
    if (!hands[player].length) next = finish(next, player);
    if (next.over || next.round !== s.round) return { ok: true, state: next };
    // 8切り：場が流れて、出した人から（上がっていたら次の人から）
    if (eight) return { ok: true, state: { ...next, top: null, turn: isActive(next, player) ? player : nextActive(next, player) } };
    return { ok: true, state: { ...next, turn: nextActive(next, player) } };
  }),
  // ほかの人の手札は隠す。交換したカードは、渡した人ともらった人にだけ見える
  view: (s, seat) => ({
    ...hideSeed(s),
    hands: hideHands(s.hands, seat, HIDDEN),
    swaps: s.swaps.map((w) => (w.from === seat || w.to === seat ? w : { ...w, ids: hideAll(w.ids, HIDDEN) })),
  }),
  getResult: (s) =>
    s.over ? rankResult(s.points, (i) => labelOf(s.names, i), "点", `${ROUNDS}回の順位の点（大富豪 ${pointsFor(s.players, 0)}点 … 大貧民 0点）`) : null,
  // CPU：場がなければ、弱い数をまとめて出す。場があれば、出せる一番弱い数（組をくずさない。ジョーカーはなるべく取っておく）
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const opts = optionsOf(s, p);
    const groupSize = (r: number) => s.hands[p].filter((x) => rankOf(x) === r && !isJoker(x)).length;
    const weak = (o: number[]) => {
      const r = rankOfPlay(o)!;
      const pw = r === 0 ? 20 : powerOf(r);
      return s.revolution && r !== 0 ? 13 - pw : pw;
    };
    const jokers = (o: number[]) => o.filter(isJoker).length;
    if (!s.top) return { type: "play", ids: pickBest(opts, (o) => -weak(o) * 10 + (o.length === groupSize(rankOfPlay(o)!) ? 5 : 0) - jokers(o) * 50, rand) };
    const ok = opts.filter((o) => {
      const r = rankOfPlay(o)!;
      return r === 0 || o.length - jokers(o) === groupSize(r) || weak(o) >= 9;
    });
    if (!ok.length) return { type: "pass" };
    return { type: "play", ids: pickBest(ok, (o) => -weak(o) - jokers(o) * 30, rand) };
  },
});

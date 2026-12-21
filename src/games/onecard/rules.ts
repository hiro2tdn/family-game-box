import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideHands, hideSeed } from "../../platform/kit/hide";

/**
 * ひみつの1枚（2〜4人）：手札はいつも1枚。番が来たら1枚引いて、2枚のうち1枚を出し、そのカードの力を使う。
 * 最後まで残るか、山がなくなったときに一番大きい数を持っていた人が、その回の勝ち。WINS 回勝った人がゲームの勝ち
 */
export const CARD_NAMES = ["", "たんてい", "のぞきめがね", "くらべっこ", "おまもり", "つむじかぜ", "とりかえっこ", "まほうのつえ", "たからばこ"];
export const CARD_HELP = [
  "",
  "ほかの人を1人選び、手札の数（2〜8）を当てる。当たったらその人はアウト",
  "ほかの人を1人選び、その手札をこっそり見る",
  "ほかの人を1人選び、手札を見せ合う。小さいほうがアウト",
  "次の自分の番まで、ほかの人のカードの力を受けない",
  "だれか1人（自分でもよい）の手札を捨てさせ、1枚引かせる",
  "ほかの人を1人選び、手札を取りかえる",
  "力はない。5か6と一緒に持っていたら、これを出さないといけない",
  "これを出したり捨てたりしたらアウト",
];
export const COUNTS = [0, 5, 2, 2, 2, 2, 1, 1, 1];
export const winsToWin = (players: number) => (players >= 4 ? 2 : 3);
/** 相手を選ぶカード（5 は自分も選べる） */
export const needsTarget = (c: number) => c === 1 || c === 2 || c === 3 || c === 5 || c === 6;

export interface OneCardState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  round: number;
  deck: number[];
  /** 伏せて抜いた1枚 */
  removed: number;
  /** 2人のときに表で抜いた3枚 */
  faceUp: number[];
  hands: number[][];
  discards: number[][];
  out: boolean[];
  safe: boolean[];
  turn: number;
  wins: number[];
  /** 回の終わり（結果を見ている） */
  ended: { winners: number[]; why: "last" | "deck" } | null;
  ready: boolean[];
  last: {
    seat: number;
    card: number;
    target: number | null;
    guess: number | null;
    /** 見た・比べた・当たったなどの結果 */
    hit: boolean;
    seen: number | null;
    mine: number | null;
    outSeat: number | null;
  } | null;
  over: boolean;
}
export type OneCardAction = { type: "play"; card: number; target?: number; guess?: number } | { type: "next" };

const alive = (s: OneCardState) => s.out.flatMap((o, i) => (o ? [] : [i]));
/** そのカードで選べる相手 */
export function targetsOf(s: OneCardState, seat: number, c: number): number[] {
  return alive(s).filter((i) => !s.safe[i] && (i !== seat || c === 5));
}
/** 今出せるカード（7 の決まりを守る） */
export function playableOf(s: OneCardState, seat: number): number[] {
  const h = s.hands[seat];
  if (h.includes(7) && h.some((c) => c === 5 || c === 6)) return [7];
  return [...new Set(h)];
}

function draw(s: OneCardState, seat: number): OneCardState {
  const deck = [...s.deck];
  const c = deck.length ? deck.pop()! : s.removed;
  return { ...s, deck, removed: s.deck.length ? s.removed : -1, hands: s.hands.map((h, i) => (i === seat ? [...h, c] : h)) };
}

function startRound(s: OneCardState, round: number, first: number): OneCardState {
  const deck = shuffled(
    COUNTS.flatMap((n, c) => Array<number>(n).fill(c)),
    seededRandom(mixSeed(s.seed, round)),
  );
  const removed = deck.pop()!;
  const faceUp = s.players === 2 ? deck.splice(deck.length - 3, 3) : [];
  const hands = Array.from({ length: s.players }, () => [deck.pop()!]);
  const base: OneCardState = {
    ...s,
    round,
    deck,
    removed,
    faceUp,
    hands,
    discards: hands.map(() => []),
    out: hands.map(() => false),
    safe: hands.map(() => false),
    turn: first,
    ended: null,
    ready: hands.map(() => false),
    last: null,
  };
  return draw(base, first);
}

function endRound(s: OneCardState, winners: number[], why: "last" | "deck"): OneCardState {
  const wins = s.wins.map((w, i) => w + (winners.includes(i) ? 1 : 0));
  return { ...s, wins, ended: { winners, why }, ready: s.ready.map(() => false), turn: -1 };
}

function afterPlay(s: OneCardState): OneCardState {
  const left = alive(s);
  if (left.length === 1) return endRound(s, left, "last");
  if (s.deck.length === 0) {
    const top = Math.max(...left.map((i) => s.hands[i][0]));
    let best = left.filter((i) => s.hands[i][0] === top);
    if (best.length > 1) {
      const sum = (i: number) => s.discards[i].reduce((a, b) => a + b, 0);
      const most = Math.max(...best.map(sum));
      best = best.filter((i) => sum(i) === most);
    }
    return endRound(s, best, "deck");
  }
  let next = nextSeat(s, s.turn);
  while (s.out[next]) next = nextSeat(s, next);
  const st = { ...s, turn: next, safe: s.safe.map((v, i) => (i === next ? false : v)) };
  return draw(st, next);
}

export const actorsOf = (s: OneCardState) =>
  s.over ? [] : s.ended ? Array.from({ length: s.players }, (_, i) => i).filter((i) => !s.ready[i]) : s.turn >= 0 ? [s.turn] : [];

export const rules = defineRules<OneCardState, OneCardAction, Record<string, never>>({
  id: "onecard",
  name: "ひみつの1枚",
  category: "cards",
  description: "手札はいつも1枚。引いて、1枚出して、カードの力で相手の手札を当てたり見たり比べたり",
  howToPlay: [
    "手札はいつも1枚。番が来たら山から1枚引いて、2枚のうち1枚を出し、そのカードの力を使います。",
    "回のはじめに、山からカードを1枚、だれにも見せずに抜いておきます（2人のときは、さらに3枚を表向きで抜いて「抜いたカード」に並べます）。",
    "1 たんてい：ほかの人の手札の数（2〜8）を当てたら、その人はアウト。2 のぞきめがね：ほかの人の手札を見る。3 くらべっこ：手札を見せ合って、小さいほうがアウト。",
    "4 おまもり：次の自分の番まで守られる。5 つむじかぜ：だれか（自分でも）の手札を捨てさせて引き直させる。6 とりかえっこ：手札を取りかえる。",
    "7 まほうのつえ：力はないが、5か6と一緒に持ったら出さないといけない。8 たからばこ：出したり捨てたりしたらアウト。",
    "最後の1人になるか、山がなくなったときに一番大きい数を持っていた人が、その回の勝ち。2〜3人は3回、4人は2回先に勝った人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const s0 = { ...base, seed, round: 0, wins: Array(base.players).fill(0), over: false } as OneCardState;
    return startRound(s0, 0, 0);
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (!actorsOf(s).includes(player)) return { ok: false, reason: "まだ番ではありません" };
    if (s.ended) {
      if (a?.type !== "next") return { ok: false, reason: "その操作はできません" };
      const ready = s.ready.map((r, i) => r || i === player);
      if (!ready.every(Boolean)) return { ok: true, state: { ...s, ready } };
      const goal = winsToWin(s.players);
      if (s.wins.some((w) => w >= goal)) return { ok: true, state: { ...s, ready, over: true } };
      return { ok: true, state: startRound({ ...s, ready }, s.round + 1, s.ended.winners[0]) };
    }
    if (a?.type !== "play" || !playableOf(s, player).includes(a.card)) return { ok: false, reason: "そのカードは出せません" };
    const c = a.card;
    const targets = targetsOf(s, player, c);
    let target: number | null = null;
    if (needsTarget(c) && targets.length) {
      if (a.target === undefined || !targets.includes(a.target)) return { ok: false, reason: "相手を選んでね" };
      target = a.target;
    }
    if (c === 1 && target !== null && (!Number.isInteger(a.guess) || a.guess! < 2 || a.guess! > 8)) return { ok: false, reason: "数を選んでね" };
    const at = s.hands[player].indexOf(c);
    let st: OneCardState = {
      ...s,
      hands: s.hands.map((h, i) => (i === player ? h.filter((_, k) => k !== at) : h)),
      discards: s.discards.map((d, i) => (i === player ? [...d, c] : d)),
    };
    const ev = { seat: player, card: c, target, guess: c === 1 && target !== null ? a.guess! : null, hit: false, seen: null as number | null, mine: null as number | null, outSeat: null as number | null };
    const knock = (i: number) => {
      st = { ...st, out: st.out.map((o, k) => o || k === i), discards: st.discards.map((d, k) => (k === i ? [...d, ...st.hands[i]] : d)), hands: st.hands.map((h, k) => (k === i ? [] : h)) };
      ev.outSeat = i;
    };
    const mine = () => st.hands[player][0];
    if (c === 8) knock(player);
    else if (target !== null) {
      const theirs = st.hands[target][0];
      if (c === 1) {
        ev.hit = theirs === ev.guess;
        if (ev.hit) knock(target);
      } else if (c === 2) ev.seen = theirs;
      else if (c === 3) {
        ev.seen = theirs;
        ev.mine = mine();
        if (mine() < theirs) knock(player);
        else if (theirs < mine()) knock(target);
      } else if (c === 5) {
        ev.seen = theirs;
        st = { ...st, hands: st.hands.map((h, k) => (k === target ? [] : h)), discards: st.discards.map((d, k) => (k === target ? [...d, theirs] : d)) };
        if (theirs === 8) {
          st = { ...st, out: st.out.map((o, k) => o || k === target) };
          ev.outSeat = target;
        } else st = draw(st, target);
      } else if (c === 6) {
        const m = mine();
        st = { ...st, hands: st.hands.map((h, k) => (k === target ? [m] : k === player ? [theirs] : h)) };
      }
    } else if (c === 4) st = { ...st, safe: st.safe.map((v, k) => v || k === player) };
    return { ok: true, state: afterPlay({ ...st, last: ev }) };
  },
  getTurn: (s) => (s.over || s.ended ? -1 : s.turn),
  getActors: actorsOf,
  // 山、伏せて抜いた1枚、ほかの人の手札（回の終わりには見せる）は隠す。
  // 2（見る）で見た手札は使った人にだけ、3（比べる）の2枚は比べた2人にだけ見える
  view: (s, seat) => {
    const l = s.last;
    const secret = l && ((l.card === 2 && seat !== l.seat) || (l.card === 3 && seat !== l.seat && seat !== l.target));
    return {
      ...hideSeed(s),
      deck: hideAll(s.deck, HIDDEN),
      removed: HIDDEN,
      hands: s.ended ? s.hands : hideHands(s.hands, seat, HIDDEN),
      last: l && secret ? { ...l, seen: l.seen === null ? null : HIDDEN, mine: l.mine === null ? null : HIDDEN } : l,
    };
  },
  getResult: (s) => (s.over ? rankResult(s.wins, (i) => labelOf(s.names, i), "勝", "勝った回数") : null),
  // CPU（テスト用）：8 は出さない。小さいほうを出しがち。当てるときは、まだ見えていない数から選ぶ
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (s.ended) return { type: "next" };
    const opts = playableOf(s, p).filter((c) => c !== 8);
    const card = opts.length ? (rand() < 0.75 ? Math.min(...opts) : opts[Math.floor(rand() * opts.length)]) : 8;
    const targets = targetsOf(s, p, card).filter((i) => i !== p || targetsOf(s, p, card).length === 1);
    const target = needsTarget(card) && targets.length ? targets[Math.floor(rand() * targets.length)] : undefined;
    const seen = [...s.discards.flat(), ...s.faceUp, ...s.hands[p]];
    const guesses = [2, 3, 4, 5, 6, 7, 8].filter((g) => seen.filter((x) => x === g).length < COUNTS[g]);
    const guess = guesses.length ? guesses[Math.floor(rand() * guesses.length)] : 2;
    return { type: "play", card, target, guess: card === 1 ? guess : undefined };
  },
});

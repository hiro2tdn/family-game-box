import { cardOf, shuffledIds } from "../../platform/kit/cards";
import { labelOf, partyBase, partyRules, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideSeed } from "../../platform/kit/hide";

/**
 * ブラックジャック：みんな同時に、ディーラー（コンピューター）と勝負する。
 * カードの合計を21に近づける（21をこえたら負け）。絵札（11〜13）は10、1 は 1 か 11。
 * 全員が止めたら、ディーラーは17以上になるまで引く。5回勝負して、点の一番多い人の勝ち
 */
export const RANKS = 13;
export const HANDS = 5;
/** 勝ったときの点（ブラックジャックで勝てば BJ_WIN） */
export const WIN = 2;
export const BJ_WIN = 3;
export const card = (id: number) => cardOf(id, RANKS);

export type Outcome = "blackjack" | "win" | "push" | "lose";
export interface JackState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 何回目か（0 から） */
  hand: number;
  deck: number[];
  dealer: number[];
  hands: number[][];
  /** もう引かない（止めた・21・こえた） */
  stood: boolean[];
  /** 勝負がついて、結果を見ているところ（全員が「次へ」を押したら次の回） */
  shown: boolean;
  /** 「次へ」を押した人 */
  ready: boolean[];
  outcomes: (Outcome | null)[];
  points: number[];
  over: boolean;
}
export type JackAction = { type: "hit" } | { type: "stand" } | { type: "next" };

/** 合計（1 は、こえない限り 11 と数える） */
export function totalOf(ids: readonly number[]): number {
  let sum = 0;
  let aces = 0;
  for (const id of ids) {
    const r = card(id).rank;
    sum += Math.min(r, 10);
    if (r === 1) aces++;
  }
  return aces && sum + 10 <= 21 ? sum + 10 : sum;
}
export const isBlackjack = (ids: readonly number[]) => ids.length === 2 && totalOf(ids) === 21;
export const POINTS: Record<Outcome, number> = { blackjack: BJ_WIN, win: WIN, push: 0, lose: -WIN };

/** 今、操作できる人 */
export const actorsOf = (s: JackState): number[] =>
  s.over ? [] : Array.from({ length: s.players }, (_, i) => i).filter((i) => (s.shown ? !s.ready[i] : !s.stood[i]));

function deal(s: Omit<JackState, "deck" | "dealer" | "hands" | "stood" | "shown" | "ready" | "outcomes">): JackState {
  const deck = shuffledIds(52, seededRandom(mixSeed(s.seed, s.hand)));
  const take = () => deck.pop() as number;
  const hands = Array.from({ length: s.players }, () => [take(), take()]);
  const dealer = [take(), take()];
  const stood = hands.map((h) => totalOf(h) === 21);
  return settleIfDone({ ...s, deck, dealer, hands, stood, shown: false, ready: hands.map(() => false), outcomes: hands.map(() => null) });
}

/** みんな止めたら、ディーラーが引いて勝負 */
function settleIfDone(s: JackState): JackState {
  if (!s.stood.every(Boolean)) return s;
  const deck = [...s.deck];
  const dealer = [...s.dealer];
  // 全員こえていたら、ディーラーは引かない
  if (s.hands.some((h) => totalOf(h) <= 21)) while (totalOf(dealer) < 17) dealer.push(deck.pop() as number);
  const d = totalOf(dealer);
  const outcomes = s.hands.map((h): Outcome => {
    const t = totalOf(h);
    if (t > 21) return "lose";
    if (isBlackjack(h) && !isBlackjack(dealer)) return "blackjack";
    if (isBlackjack(dealer) && !isBlackjack(h)) return "lose";
    if (d > 21 || t > d) return "win";
    return t === d ? "push" : "lose";
  });
  return { ...s, deck, dealer, outcomes, shown: true, points: s.points.map((p, i) => p + POINTS[outcomes[i]]) };
}

export const rules = defineRules<JackState, JackAction, Record<string, never>>({
  id: "blackjack",
  name: "ブラックジャック",
  category: "classic",
  description: "みんな同時にディーラーと勝負。カードの合計を21に近づける。21をこえたら負け",
  howToPlay: [
    "みんなに2枚ずつ配ります。ディーラー（コンピューター）は1枚だけ見えています。",
    "カードの合計を21に近づけます。11〜13は10、1は1か11（こえない方）で数えます。",
    "「引く」でもう1枚。「止める」でそこまで。21をこえたら、その時点で負けです。",
    "みんなが止めたら、ディーラーは合計が17以上になるまで引きます。ディーラーより21に近ければ勝ち（ディーラーが21をこえたら、こえていない人はみんな勝ち）。",
    `勝ちは +${WIN}点、最初の2枚で21（ブラックジャック）なら +${BJ_WIN}点、引き分けは 0点、負けは -${WIN}点。`,
    `${HANDS}回勝負して、点の一番多い人の勝ち。みんな同時に遊びます。`,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return deal({ ...base, seed, hand: 0, points: Array(base.players).fill(0), over: false });
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (!actorsOf(s).includes(player)) return { ok: false, reason: "待っててね" };
    if (s.shown) {
      if (a?.type !== "next") return { ok: false, reason: "「次へ」を押してね" };
      const ready = s.ready.map((r, i) => r || i === player);
      if (!ready.every(Boolean)) return { ok: true, state: { ...s, ready } };
      const hand = s.hand + 1;
      if (hand >= HANDS) return { ok: true, state: { ...s, ready, over: true } };
      return { ok: true, state: deal({ ...s, hand }) };
    }
    if (a?.type === "stand") return { ok: true, state: settleIfDone({ ...s, stood: s.stood.map((x, i) => x || i === player) }) };
    if (a?.type !== "hit") return { ok: false, reason: "その操作はできません" };
    const deck = [...s.deck];
    const got = deck.pop() as number;
    const mine = [...s.hands[player], got];
    const done = totalOf(mine) >= 21;
    return {
      ok: true,
      state: settleIfDone({ ...s, deck, hands: s.hands.map((h, i) => (i === player ? mine : h)), stood: s.stood.map((x, i) => x || (i === player && done)) }),
    };
  },
  getTurn: () => -1,
  getActors: actorsOf,
  // 山と、ディーラーの伏せたカード（2枚目から。みんなが止めるまで）は隠す。みんなの手札は表向き
  view: (s) => ({ ...hideSeed(s), deck: hideAll(s.deck, HIDDEN), dealer: s.shown ? s.dealer : s.dealer.map((id, i) => (i === 0 ? id : HIDDEN)) }),
  getResult: (s) => (s.over ? rankResult(s.points, (i) => labelOf(s.names, i), "点", `${HANDS}回の合計`) : null),
  // CPU：16以下なら引く（ディーラーの見えているカードが弱いときは12から止める）
  cpuAction: (s, p) => {
    if (s.shown) return { type: "next" };
    const t = totalOf(s.hands[p]);
    const up = Math.min(card(s.dealer[0]).rank, 10);
    const stop = up >= 2 && up <= 6 ? 12 : 17;
    return t < stop ? { type: "hit" } : { type: "stand" };
  },
});

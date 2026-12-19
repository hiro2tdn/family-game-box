import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { SHIRITORI_WORDS } from "../../platform/kit/words";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideHands } from "../../platform/kit/hide";

/**
 * しりとりバトル：言葉のカードを手札に持って、しりとりでつなげて出していく。
 * 今の言葉の最後の字と同じ行（「き」なら か・き・く・け・こ）で始まるカードが出せる。同じ字（ぴったり）なら、もう1枚出せる。
 * 出せないときは1枚引く。手札を先に全部出した人の勝ち（その周の最後の人まで続けて、出し切った人みんなの勝ち）
 */
/** 最初の手札 */
export const HAND = 5;
/** 手札の上限（これ以上は引けない） */
export const MAX_HAND = 10;
/** 1人の番の数の上限（ここで決まらなければ、手札の少ない人の勝ち） */
export const ROUNDS = 25;

/** 「ん」で終わる言葉は使わない */
export const POOL = SHIRITORI_WORDS.filter((w) => !w.endsWith("ん"));

const DAKU: Record<string, string> = {};
"がぎぐげござじずぜぞだぢづでどばびぶべぼ".split("").forEach((c, i) => (DAKU[c] = "かきくけこさしすせそたちつてとはひふへほ"[i]));
"ぱぴぷぺぽ".split("").forEach((c, i) => (DAKU[c] = "はひふへほ"[i]));
/** 濁点・半濁点をとった字（「ば」も「は」も「ぱ」も同じに見る） */
export const plain = (ch: string) => DAKU[ch] ?? ch;
export const headOf = (w: string) => plain(w[0]);
export const tailOf = (w: string) => plain(w[w.length - 1]);

/** 五十音の行 */
export const ROWS = ["あいうえお", "かきくけこ", "さしすせそ", "たちつてと", "なにぬねの", "はひふへほ", "まみむめも", "やゆよ", "らりるれろ", "わを"];
export const rowOf = (ch: string) => ROWS.findIndex((r) => r.includes(plain(ch)));
/** 五十音の段（あ段・い段…）。や行は い段・え段がないので、や=あ段・ゆ=う段・よ=お段、を=お段 */
export const COLS = ["あかさたなはまやらわ", "いきしちにひみり", "うくすつぬふむゆる", "えけせてねへめれ", "おこそとのほもよろを"];
export const colOf = (ch: string) => COLS.findIndex((c) => c.includes(plain(ch)));

export interface ShiritoriState extends PartyBase {
  /** 山札（POOL の番号。前から引く） */
  deck: number[];
  /** 席ごとの手札（POOL の番号） */
  hands: number[][];
  /** 今の言葉 */
  word: string;
  turn: number;
  /** 周の数（席0 に戻るたびに +1） */
  round: number;
  /** ぴったりで、続けてもう1枚出せるところ */
  again: boolean;
  /** 続けて出せなかった人の数（みんな出せなかったら、山札から新しい言葉） */
  stuck: number;
  over: boolean;
  last: { seat: number; word: string | null; exact: boolean; fresh: string | null } | null;
}
export type ShiritoriAction = { type: "play"; card: number } | { type: "draw" } | { type: "end" };

/** そのカードが今の言葉につながるか（exact：同じ字） */
export const fits = (word: string, card: string) => rowOf(headOf(card)) === rowOf(tailOf(word)) || colOf(headOf(card)) === colOf(tailOf(word));
export const exactFit = (word: string, card: string) => headOf(card) === tailOf(word);
/** 手札の中で出せるカード */
export const playable = (s: ShiritoriState, p: number) => s.hands[p].filter((c) => fits(s.word, POOL[c]));
export const isOver = (s: ShiritoriState) => s.over;

/** 番を次の人へ。席0 に戻ったら周を数え、出し切った人がいればそこで終わり */
function pass(s: ShiritoriState, player: number): ShiritoriState {
  const turn = nextSeat(s, player);
  const round = turn === 0 ? s.round + 1 : s.round;
  const done = s.hands.some((h) => h.length === 0);
  const over = (turn === 0 && done) || round >= ROUNDS;
  return { ...s, turn, round, again: false, over };
}

/** 出せずに番が終わる。みんな続けて出せなかったら、山札から新しい言葉（山札もなければ終わり） */
function giveUp(s: ShiritoriState, player: number): ShiritoriState {
  const stuck = s.stuck + 1;
  if (stuck < s.players) return pass({ ...s, stuck }, player);
  if (s.deck.length === 0) return { ...pass({ ...s, stuck }, player), over: true };
  const fresh = POOL[s.deck[0]];
  return pass({ ...s, deck: s.deck.slice(1), word: fresh, stuck: 0, last: s.last && { ...s.last, fresh } }, player);
}

export const rules = defineRules<ShiritoriState, ShiritoriAction, Record<string, never>>({
  id: "shiritori",
  name: "しりとりバトル",
  category: "words",
  description: "言葉のカードを、しりとりでつなげて出していく。手札を先に全部出した人の勝ち",
  howToPlay: [
    `言葉のカードを${HAND}枚ずつ持って始めます。ほかの人の手札は見えません。`,
    "自分の番に、今の言葉の最後の字と同じ行で始まるカードを1枚出せます（「き」で終わったら、か・き・く・け・こ で始まる言葉）。点々や丸は気にしません。",
    "最後の字とぴったり同じ字で始まるカードを出したら、続けてもう1枚出せます（出さずに「終わる」もできます）。",
    `出せるカードがないときは、1枚引いて番が終わります（手札は${MAX_HAND}枚まで）。みんなが続けて出せなかったら、山札から新しい言葉になります。`,
    "手札を全部出した人が出たら、その周の最後の人まで続けます。出し切った人みんなの勝ち。",
    `${ROUNDS}周で決まらなければ、手札の一番少ない人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const all = shuffled(POOL.map((_, i) => i), seededRandom(seed));
    const hands = Array.from({ length: base.players }, (_, p) => all.slice(p * HAND, (p + 1) * HAND));
    const deck = all.slice(base.players * HAND);
    const word = POOL[deck[0]];
    return { ...base, deck: deck.slice(1), hands, word, turn: 0, round: 0, again: false, stuck: 0, over: false, last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    const hand = s.hands[player];
    if (a?.type === "play") {
      if (!hand.includes(a.card) || !fits(s.word, POOL[a.card])) return { ok: false, reason: "つながるカードを選んでね" };
      const word = POOL[a.card];
      const exact = exactFit(s.word, word);
      const hands = s.hands.map((h, p) => (p === player ? h.filter((c) => c !== a.card) : h));
      const next: ShiritoriState = { ...s, hands, word, stuck: 0, last: { seat: player, word, exact, fresh: null } };
      // ぴったりなら続けてもう1枚（手札がなくなったら次の人へ）
      if (exact && hands[player].length > 0) return { ok: true, state: { ...next, again: true } };
      return { ok: true, state: pass(next, player) };
    }
    if (a?.type === "end") {
      if (!s.again) return { ok: false, reason: "その操作はできません" };
      // 引いたカードを出さずに終わるのは、出せなかったのと同じ
      return { ok: true, state: s.last?.seat === player && s.last.word === null ? giveUp(s, player) : pass(s, player) };
    }
    if (a?.type !== "draw" || s.again) return { ok: false, reason: "その操作はできません" };
    if (playable(s, player).length > 0) return { ok: false, reason: "出せるカードがあります" };
    if (s.deck.length === 0 || hand.length >= MAX_HAND) return { ok: true, state: giveUp({ ...s, last: { seat: player, word: null, exact: false, fresh: null } }, player) };
    const card = s.deck[0];
    const next: ShiritoriState = {
      ...s,
      deck: s.deck.slice(1),
      hands: s.hands.map((h, p) => (p === player ? [...h, card] : h)),
      last: { seat: player, word: null, exact: false, fresh: null },
    };
    // 引いたカードがつながれば、そのまま出してもよい（出さずに「終わる」もできる）
    if (fits(s.word, POOL[card])) return { ok: true, state: { ...next, again: true } };
    return { ok: true, state: giveUp(next, player) };
  }),
  // 山札と、ほかの人の手札は隠す
  view: (s, seat) => ({ ...s, deck: hideAll(s.deck, HIDDEN), hands: hideHands(s.hands, seat, HIDDEN) }),
  getResult: (s) => {
    if (!s.over) return null;
    const left = s.hands.map((h) => h.length);
    const reason = left.some((n) => n === 0) ? "手札を全部出した" : "手札の少なさで決まった";
    return rankResult(left, (i) => labelOf(s.names, i), "枚", reason, true);
  },
  // CPU：ぴったりのカードを先に（もう1枚出せる）。次の人が出しにくい行で終わるカードを好む。
  // ぴったりのあと、出せるカードがなければ「終わる」
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const can = playable(s, p);
    if (!can.length) return s.again ? { type: "end" } : { type: "draw" };
    // まだ見ていないカードで、その行で始まるものの数（少ないほど次の人が出しにくい）
    const unseen = s.deck.concat(...s.hands.filter((_, q) => q !== p));
    const rowCount = ROWS.map((_, r) => unseen.filter((c) => rowOf(headOf(POOL[c])) === r).length);
    const card = pickBest(can, (c) => (exactFit(s.word, POOL[c]) ? 20 : 0) - rowCount[rowOf(tailOf(POOL[c]))] * 0.3 + rand(), rand);
    return { type: "play", card };
  },
});

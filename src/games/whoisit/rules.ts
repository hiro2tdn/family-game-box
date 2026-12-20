import { DUO_HOWTO, duoBase, duoRules, other, type DuoBase } from "../../platform/kit/duo";
import { pick, pickBest } from "../../platform/kit/cpu";
import { labelOf, partlyChosen } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { defineRules } from "../../platform/types";
import { HIDDEN } from "../../platform/kit/hide";

/**
 * だれでしょう？：20人のどうぶつの中から、おたがいに1人をこっそり選ぶ。
 * 2人同時に「いぬ？」「赤い服？」のように質問して（答えは自動で出て、ちがう子は消える）、相手の子をしぼりこむ。
 * 質問のかわりに「この子だ！」と当てたら勝ち（はずれたら、その子が消えるだけ）。同じラウンドに2人とも当てたら引き分け
 */
export const ANIMALS = ["いぬ", "ねこ", "うさぎ", "くま"] as const;
export const COLORS = ["赤", "青", "黄", "緑"] as const;
/** 持ち物（どの子も1つ持っている） */
export const ITEMS = ["ぼうし", "めがね", "リボン", "マフラー"] as const;
/** 並ぶ人数 */
export const CAST = 20;

export interface Who {
  animal: number;
  color: number;
  item: number;
}
/** 質問：どの見た目（a 動物・c 服の色・i 持ち物）が、どれか */
export type Question = { kind: "a" | "c" | "i"; v: number };
export const QUESTIONS: Question[] = [
  ...ANIMALS.map((_, v) => ({ kind: "a" as const, v })),
  ...COLORS.map((_, v) => ({ kind: "c" as const, v })),
  ...ITEMS.map((_, v) => ({ kind: "i" as const, v })),
];
const COLOR_WORDS = ["赤い服", "青い服", "黄色い服", "緑の服"];
/** 質問の言葉（ボタンは「？」なし） */
export const questionWord = (q: Question) => (q.kind === "a" ? ANIMALS[q.v] : q.kind === "c" ? COLOR_WORDS[q.v] : ITEMS[q.v]);
export const matches = (w: Who, q: Question) => (q.kind === "a" ? w.animal : q.kind === "c" ? w.color : w.item) === q.v;

/** 1回の操作：質問か、当てる */
export type Pick = { q: Question } | { guess: number };
/** 前のラウンドの結果（席ごと） */
export type Outcome = { q: Question; yes: boolean } | { guess: number; right: boolean };

export interface WhoState extends DuoBase {
  cast: Who[];
  /** 選んだ子（まだなら null） */
  secrets: (number | null)[];
  /** asked[席] = その席がした質問と答え */
  asked: { q: Question; yes: boolean }[][];
  /** missed[席] = その席が「この子だ！」ではずした子（こうほから消える） */
  missed: number[][];
  /** 今のラウンド（0から） */
  round: number;
  /** 今のラウンドに選んだ操作（まだなら null）。2人そろうまでサーバーが預かる */
  picks: (Pick | null)[];
  /** 勝った席。引き分けは -1、まだなら null */
  winner: number | null;
  /** 前のラウンドの結果（席ごと）。まだなら null */
  last: Outcome[] | null;
}
export type WhoAction = { type: "choose"; who: number } | { type: "ask"; q: Question; round: number } | { type: "guess"; who: number; round: number };

/** その席から見て、相手の子のこうほ（質問の答えに合う子） */
export const candidates = (s: WhoState, seat: number) =>
  s.cast.map((_, i) => i).filter((i) => !s.missed[seat].includes(i) && s.asked[seat].every((a) => matches(s.cast[i], a.q) === a.yes));
export const ready = (s: WhoState) => s.secrets.every((x) => x !== null);
const validQ = (q: unknown): q is Question => QUESTIONS.some((x) => x.kind === (q as Question)?.kind && x.v === (q as Question)?.v);
const sameQ = (a: Question, b: Question) => a.kind === b.kind && a.v === b.v;

/** 2人の操作がそろった：答えを出して、当てた・はずした人がいれば勝負を決める */
function resolve(s: WhoState, picks: Pick[]): WhoState {
  const last: Outcome[] = picks.map((pk, p) => {
    const secret = s.cast[s.secrets[other(p)]!];
    return "q" in pk ? { q: pk.q, yes: matches(secret, pk.q) } : { guess: pk.guess, right: pk.guess === s.secrets[other(p)] };
  });
  const asked = s.asked.map((x, p) => {
    const o = last[p];
    return "q" in o ? [...x, { q: o.q, yes: o.yes }] : x;
  });
  // はずした子は、こうほから消えるだけ（負けにはならない）
  const missed = s.missed.map((x, p) => {
    const o = last[p];
    return "guess" in o && !o.right ? [...x, o.guess] : x;
  });
  // 当てた人が勝ち。同じラウンドに2人とも当てたら引き分け
  const right = last.map((o) => "guess" in o && o.right);
  const winner = right[0] && right[1] ? -1 : right[0] ? 0 : right[1] ? 1 : null;
  return { ...s, asked, missed, last, winner, round: s.round + 1, picks: [null, null] };
}

export const rules = defineRules<WhoState, WhoAction, Record<string, never>>({
  id: "whoisit",
  name: "だれでしょう？",
  ...duoRules(),
  category: "deduce",
  description: "相手がこっそり選んだどうぶつを、質問でしぼりこんで当てる。2人同時に進む",
  howToPlay: [
    `${CAST}人のどうぶつから、自分の子を1人こっそり選びます。相手には見えません。`,
    "2人同時に、相手の子について1つ質問します（「いぬ？」「赤い服？」「めがね？」など）。2人がそろうと答えが出て、合わない子は消えます。",
    "質問のかわりに、残っている子を選んで「この子だ！」と当てることもできます。当たれば勝ち。はずれたら、その子が消えるだけ（1回分の質問を使ったことになります）。同じときに2人とも当てたら引き分け。",
    "上の小さい表は、相手から見た残りの子です。相手がどこまでしぼったか見ながら、当てるときを決めよう。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, _players, names) => {
    const all: Who[] = [];
    ANIMALS.forEach((_, animal) => COLORS.forEach((_, color) => ITEMS.forEach((_, item) => all.push({ animal, color, item }))));
    // どの動物も5人ずつ（動物ごとに、色と持ち物の組み合わせを4つ選ぶ）。並びはシードで
    const rand = seededRandom(mixSeed(seed, 3));
    const cast = shuffled(
      ANIMALS.flatMap((_, a) => shuffled(all.filter((w) => w.animal === a), rand).slice(0, CAST / ANIMALS.length)),
      rand,
    );
    return { ...duoBase(names), cast, secrets: [null, null], asked: [[], []], missed: [[], []], round: 0, picks: [null, null], winner: null, last: null };
  },
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type === "choose") {
      if (s.secrets[player] !== null) return { ok: false, reason: "もう選びました" };
      if (!(Number.isInteger(a.who) && a.who >= 0 && a.who < s.cast.length)) return { ok: false, reason: "その子は選べません" };
      return { ok: true, state: { ...s, secrets: s.secrets.map((x, p) => (p === player ? a.who : x)) } };
    }
    if (!ready(s)) return { ok: false, reason: "2人が子を選ぶのを待ってね" };
    if (a?.type !== "ask" && a?.type !== "guess") return { ok: false, reason: "その操作はできません" };
    if (a.round !== s.round) return { ok: false, reason: "その操作はできません" };
    if (s.picks[player] !== null) return { ok: false, reason: "もう選びました" };
    let pk: Pick;
    if (a.type === "ask") {
      if (!validQ(a.q)) return { ok: false, reason: "その質問はできません" };
      if (s.asked[player].some((x) => sameQ(x.q, a.q))) return { ok: false, reason: "その質問はもうしました" };
      pk = { q: { kind: a.q.kind, v: a.q.v } };
    } else {
      if (!candidates(s, player).includes(a.who)) return { ok: false, reason: "残っている子から選んでね" };
      pk = { guess: a.who };
    }
    const picks = s.picks.map((x, p) => (p === player ? pk : x));
    if (picks.some((x) => x === null)) return { ok: true, state: { ...s, picks } };
    return { ok: true, state: resolve(s, picks as Pick[]) };
  },
  // 相手が選んだ子と、今のラウンドの相手の操作は隠す（選んだかどうかはわかる）
  view: (s, seat) => ({
    ...s,
    secrets: s.secrets.map((x, p) => (x === null || p === seat ? x : HIDDEN)),
    picks: s.picks.map((x, p) => (x === null || p === seat ? x : { guess: HIDDEN })),
  }),
  getTurn: () => -1,
  // 子を選ぶときも、質問するときも、2人そろうまでサーバーが預かる
  secretChoices: (s) => s.winner === null && (ready(s) ? partlyChosen(s.picks.map((x) => x !== null)) : partlyChosen(s.secrets.map((x) => x !== null))),
  getActors: (s) =>
    s.winner !== null ? [] : ready(s) ? s.picks.flatMap((x, p) => (x === null ? [p] : [])) : s.secrets.flatMap((x, p) => (x === null ? [p] : [])),
  getResult: (s) => {
    if (s.winner === null) return null;
    const details = [0, 1].map((p) => `${labelOf(s.names, p)}の子：${describe(s.cast[s.secrets[p]!])}`);
    if (s.winner === -1) return { winner: null, reason: "2人とも当てた", details };
    return { winner: s.winner, reason: `${labelOf(s.names, s.winner)}が当てた`, details };
  },
  // CPU：こうほがちょうど半分ずつに分かれる質問をする。1人にしぼれたら当てる。
  // 2人まで減ったときと、相手がもう1人にしぼれていたとき（次に当てられる）は、賭けて当てにいく。
  // 弱い：分かれ方を考えずに質問する。普通：だいたいよく分かれる質問をする。強い：いつも一番よく分かれる質問をして、相手が近いと早めに賭ける
  cpuAction: (s, p, seed, level) => {
    const rand = seededRandom(seed);
    if (s.secrets[p] === null) return { type: "choose", who: Math.floor(rand() * s.cast.length) };
    const mine = candidates(s, p);
    const theirs = candidates(s, other(p)).length;
    // はずれても負けないので、2人まで減ったら当てにいく（質問で1人消すのと同じ1回で、当たることもある）
    const gamble = mine.length === 2 || (level > 0 && theirs === 1) || (level === 2 && mine.length === 3 && theirs <= 2);
    if (mine.length === 1 || gamble) return { type: "guess", who: pick(mine, rand), round: s.round };
    const open = QUESTIONS.filter((q) => !s.asked[p].some((x) => sameQ(x.q, q)));
    const split = (q: Question) => Math.min(...[true, false].map((y) => mine.filter((i) => matches(s.cast[i], q) === y).length));
    if (level === 0) {
      const useful = open.filter((q) => split(q) > 0);
      return { type: "ask", q: pick(useful.length ? useful : open, rand), round: s.round };
    }
    // 普通は、一番よく分かれる質問の近くから選ぶ（いつも一番とはかぎらない）
    const q = pickBest(open, (q) => split(q) + (level === 1 ? rand() * 1.5 : 0), rand);
    return { type: "ask", q, round: s.round };
  },
});

/** 子の見た目の説明（結果の表示用） */
export const describe = (w: Who) => `${COLOR_WORDS[w.color]}の${ANIMALS[w.animal]}` + `（${ITEMS[w.item]}）`;

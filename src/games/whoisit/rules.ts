import { DUO_HOWTO, duoBase, duoRules, other, type DuoBase } from "../../platform/kit/duo";
import { pick, pickBest } from "../../platform/kit/cpu";
import { labelOf } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { defineRules } from "../../platform/types";
import { HIDDEN } from "../../platform/kit/hide";

/**
 * だれでしょう？：20人のどうぶつの中から、おたがいに1人をこっそり選ぶ。
 * 順番に「いぬ？」「赤い服？」のように質問して（答えは自動で出て、ちがう子は消える）、相手の子をしぼりこむ。
 * 自分の番に「この子だ！」と当てたら勝ち（はずれたら負け）。先の人が当てたら、あとの人にも最後の1回がある
 */
export const ANIMALS = ["いぬ", "ねこ", "うさぎ", "くま", "ぶた"] as const;
export const COLORS = ["赤", "青", "黄", "緑"] as const;
/** 持ち物（最後の「なし」は質問にない） */
export const ITEMS = ["ぼうし", "めがね", "リボン", "なし"] as const;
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
  ...ITEMS.slice(0, 3).map((_, v) => ({ kind: "i" as const, v })),
];
const COLOR_WORDS = ["赤い服", "青い服", "黄色い服", "緑の服"];
/** 質問の言葉（ボタンは「？」なし） */
export const questionWord = (q: Question) => (q.kind === "a" ? ANIMALS[q.v] : q.kind === "c" ? COLOR_WORDS[q.v] : ITEMS[q.v]);
export const matches = (w: Who, q: Question) => (q.kind === "a" ? w.animal : q.kind === "c" ? w.color : w.item) === q.v;

export interface WhoState extends DuoBase {
  cast: Who[];
  /** 選んだ子（まだなら null） */
  secrets: (number | null)[];
  /** asked[席] = その席がした質問と答え */
  asked: { q: Question; yes: boolean }[][];
  turn: number;
  /** 番の数（席ごと） */
  turns: number[];
  /** 当てた（その席の何回めの番か）。まだなら null */
  solved: (number | null)[];
  winner: number | null;
  last: { seat: number; q?: Question; yes?: boolean; guess?: number; right?: boolean } | null;
}
export type WhoAction = { type: "choose"; who: number } | { type: "ask"; q: Question } | { type: "guess"; who: number };

/** その席から見て、相手の子のこうほ（質問の答えに合う子） */
export const candidates = (s: WhoState, seat: number) =>
  s.cast.map((_, i) => i).filter((i) => s.asked[seat].every((a) => matches(s.cast[i], a.q) === a.yes));
export const ready = (s: WhoState) => s.secrets.every((x) => x !== null);
const validQ = (q: unknown): q is Question => QUESTIONS.some((x) => x.kind === (q as Question)?.kind && x.v === (q as Question)?.v);

/** 番を終える。先の人（席0）が当てていたら、あとの人の番が終わったところで決まる */
function endTurn(s: WhoState, player: number): WhoState {
  const turns = s.turns.map((n, p) => (p === player ? n + 1 : n));
  const next = { ...s, turns, turn: other(player) };
  if (player === 1 && s.solved[0] !== null) return { ...next, winner: s.solved[1] !== null ? -1 : 0 };
  return next;
}

export const rules = defineRules<WhoState, WhoAction, Record<string, never>>({
  id: "whoisit",
  name: "だれでしょう？",
  ...duoRules(),
  category: "deduce",
  description: "相手がこっそり選んだどうぶつを、質問でしぼりこんで当てる。はずれたら負け",
  howToPlay: [
    `${CAST}人のどうぶつから、自分の子を1人こっそり選びます。相手には見えません。`,
    "自分の番に、相手の子について1つ質問します（「いぬ？」「赤い服？」「めがね？」など）。答えは自動で出て、合わない子は消えます。",
    "質問のかわりに、残っている子を選んで「この子だ！」と当てることもできます。はずれたら負けです。",
    "先の人が当てたら、あとの人にも最後の1回があります。あとの人も当てたら引き分けです。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, _players, names) => {
    const all: Who[] = [];
    ANIMALS.forEach((_, animal) => COLORS.forEach((_, color) => ITEMS.forEach((_, item) => all.push({ animal, color, item }))));
    // どの動物も4人ずつ（動物ごとに、色と持ち物の組み合わせを4つ選ぶ）。並びはシードで
    const rand = seededRandom(mixSeed(seed, 3));
    const cast = shuffled(
      ANIMALS.flatMap((_, a) => shuffled(all.filter((w) => w.animal === a), rand).slice(0, CAST / ANIMALS.length)),
      rand,
    );
    return { ...duoBase(names), cast, secrets: [null, null], asked: [[], []], turn: 0, turns: [0, 0], solved: [null, null], winner: null, last: null };
  },
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type === "choose") {
      if (s.secrets[player] !== null) return { ok: false, reason: "もう選びました" };
      if (!(Number.isInteger(a.who) && a.who >= 0 && a.who < s.cast.length)) return { ok: false, reason: "その子は選べません" };
      return { ok: true, state: { ...s, secrets: s.secrets.map((x, p) => (p === player ? a.who : x)) } };
    }
    if (!ready(s)) return { ok: false, reason: "2人が子を選ぶのを待ってね" };
    if (player !== s.turn) return { ok: false, reason: "まだ番ではありません" };
    const secret = s.secrets[other(player)]!;
    if (a?.type === "ask") {
      if (!validQ(a.q)) return { ok: false, reason: "その質問はできません" };
      const q = { kind: a.q.kind, v: a.q.v };
      const yes = matches(s.cast[secret], q);
      const asked = s.asked.map((x, p) => (p === player ? [...x, { q, yes }] : x));
      return { ok: true, state: endTurn({ ...s, asked, last: { seat: player, q, yes } }, player) };
    }
    if (a?.type === "guess") {
      if (!candidates(s, player).includes(a.who)) return { ok: false, reason: "残っている子から選んでね" };
      const right = a.who === secret;
      const next = { ...s, last: { seat: player, guess: a.who, right } };
      // はずれたら、その場で負け
      if (!right) return { ok: true, state: { ...next, winner: other(player) } };
      const solved = s.solved.map((x, p) => (p === player ? s.turns[player] + 1 : x));
      // あとの人（席1）が当てたら決まる。先の人なら、あとの人に最後の1回
      if (player === 1) return { ok: true, state: { ...next, solved, winner: s.solved[0] !== null ? -1 : 1 } };
      return { ok: true, state: endTurn({ ...next, solved }, player) };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  // 相手が選んだ子は隠す（選んだかどうかはわかる）
  view: (s, seat) => ({ ...s, secrets: s.secrets.map((x, p) => (x === null || p === seat ? x : HIDDEN)) }),
  getTurn: (s) => (s.winner !== null || !ready(s) ? -1 : s.turn),
  getActors: (s) => (s.winner !== null ? [] : ready(s) ? [s.turn] : s.secrets.flatMap((x, p) => (x === null ? [p] : []))),
  getResult: (s) => {
    if (s.winner === null) return null;
    const details = [0, 1].map((p) => `${labelOf(s.names, p)}の子：${describe(s.cast[s.secrets[p]!])}`);
    const wrong = s.last?.right === false;
    if (s.winner === -1) return { winner: null, reason: "2人とも当てた", details };
    const w = s.winner;
    return { winner: w, reason: wrong ? `${labelOf(s.names, other(w))}がはずした` : `${labelOf(s.names, w)}が当てた`, details };
  },
  // CPU：こうほがちょうど半分ずつに分かれる質問をする。1人にしぼれたら当てる。
  // 2人まで減って、相手も近いとき（または相手がもう当てたとき）は思いきって当てる。
  // 弱い：分かれ方を考えずに質問する。普通：だいたいよく分かれる質問をする。強い：いつも一番よく分かれる質問をして、相手が次に当てそうなら早めに賭ける
  cpuAction: (s, p, seed, level) => {
    const rand = seededRandom(seed);
    if (s.secrets[p] === null) return { type: "choose", who: Math.floor(rand() * s.cast.length) };
    const mine = candidates(s, p);
    const theirs = candidates(s, other(p)).length;
    const gamble = (mine.length === 2 && theirs <= 2) || (level === 2 && mine.length === 3 && theirs === 1);
    if (mine.length === 1 || s.solved[other(p)] !== null || gamble) return { type: "guess", who: pick(mine, rand) };
    const split = (q: Question) => Math.min(...[true, false].map((y) => mine.filter((i) => matches(s.cast[i], q) === y).length));
    if (level === 0) {
      const useful = QUESTIONS.filter((q) => split(q) > 0);
      return { type: "ask", q: pick(useful.length ? useful : QUESTIONS, rand) };
    }
    // 普通は、一番よく分かれる質問の近くから選ぶ（いつも一番とはかぎらない）
    const q = pickBest(QUESTIONS, (q) => split(q) + (level === 1 ? rand() * 1.5 : 0), rand);
    return { type: "ask", q };
  },
});

/** 子の見た目の説明（結果の表示用） */
export const describe = (w: Who) => `${COLOR_WORDS[w.color]}の${ANIMALS[w.animal]}` + (w.item < 3 ? `（${ITEMS[w.item]}）` : "");

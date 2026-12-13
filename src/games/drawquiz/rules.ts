import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * お絵かきクイズ（3〜4人）：1人がお題の絵をかき、ほかの人は6つの答えから早い者勝ちで当てる。
 * 当たった順に 3・2・1 点。かいた人は、当たった人1人につき1点。まちがえたら、その回はもう答えられない。
 * 答えの速さは、それぞれのスマホで「その回が始まってから押すまで」の時間（ms）で比べる。かく人は順番に交代
 */
export const WORDS = [
  "りんご", "バナナ", "ぶどう", "スイカ", "いちご", "ケーキ", "おにぎり", "ラーメン", "アイス", "傘",
  "時計", "めがね", "自転車", "電車", "飛行機", "船", "車", "ロケット", "家", "木",
  "花", "太陽", "月", "星", "雲", "雪だるま", "山", "魚", "鳥", "うさぎ",
  "ぞう", "きりん", "へび", "かめ", "ペンギン", "ライオン", "くま", "帽子", "靴", "手袋",
  "はさみ", "鉛筆", "本", "テレビ", "電話", "鍵", "王冠", "ギター", "ボール", "風船",
  "信号", "橋", "お城", "灯台", "テント", "ろうそく", "プレゼント", "歯ブラシ", "コップ", "椅子",
];
export const CHOICES = 6;
export const ROUND_MS = 60000;
export const MAX_STROKES = 60;
export const MAX_POINTS = 200;
export const SIZE = 1000;
export const POINTS = [3, 2, 1];
export const roundsOf = (players: number) => (players === 3 ? 6 : 4);

export type Stroke = number[];
export interface QuizState extends PartyBase {
  seed: number;
  round: number;
  rounds: number;
  strokes: Stroke[];
  /** 席ごとの答え（まだなら undefined、時間切れ null） */
  answers: ({ choice: number; ms: number } | null | undefined)[];
  scores: number[];
  last: { round: number; drawer: number; word: string; got: number[]; points: number[]; strokes: Stroke[] } | null;
}
export type QuizAction = { type: "stroke"; points: number[] } | { type: "answer"; choice: number | null; ms: number };

export const isOver = (s: QuizState) => s.round >= s.rounds;
export const drawerOf = (s: { round: number; players: number }) => s.round % s.players;
/** その回のお題と、答えの6つ（お題の場所） */
export function quizOf(seed: number, round: number): { word: string; choices: string[]; answer: number } {
  const rand = seededRandom(mixSeed(seed, 300 + round));
  const order = shuffled(WORDS, seededRandom(mixSeed(seed, 77)));
  const word = order[round % order.length];
  const others = shuffled(
    WORDS.filter((w) => w !== word),
    rand,
  ).slice(0, CHOICES - 1);
  const choices = shuffled([word, ...others], rand);
  return { word, choices, answer: choices.indexOf(word) };
}
const guessers = (s: QuizState) => Array.from({ length: s.players }, (_, i) => i).filter((i) => i !== drawerOf(s));

function finishRound(s: QuizState): QuizState {
  const q = quizOf(s.seed, s.round);
  const right = guessers(s)
    .flatMap((i) => {
      const a = s.answers[i];
      return a && a.choice === q.answer ? [{ seat: i, ms: a.ms }] : [];
    })
    .sort((a, b) => a.ms - b.ms || a.seat - b.seat);
  const points = Array(s.players).fill(0);
  right.forEach((r, k) => (points[r.seat] += POINTS[k] ?? 1));
  points[drawerOf(s)] += right.length;
  return {
    ...s,
    round: s.round + 1,
    strokes: [],
    answers: Array(s.players).fill(undefined),
    scores: s.scores.map((v, i) => v + points[i]),
    last: { round: s.round, drawer: drawerOf(s), word: q.word, got: right.map((r) => r.seat), points, strokes: s.strokes },
  };
}

export const rules = defineRules<QuizState, QuizAction, Record<string, never>>({
  id: "drawquiz",
  name: "お絵かきクイズ",
  category: "words",
  description: "1人が絵をかき、ほかの人は6つの答えから早い者勝ちで当てる。かく人は交代",
  howToPlay: [
    "かく人にだけ、お題が見えます。かく人はお題の絵をかきます（字は書かないでね）。",
    "ほかの人は、絵を見ながら6つの答えから1つ選びます。当たった順に3点・2点・1点。まちがえたら、その回はもう答えられません。",
    "かいた人は、当たった人1人につき1点。答えの速さは、それぞれのスマホで回が始まってから押すまでの時間で比べます。",
    "かく人は順番に交代します（3人は2周、4人は1周）。点の合計が多い人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, 3);
    return { ...base, seed, round: 0, rounds: roundsOf(base.players), strokes: [], answers: Array(base.players).fill(undefined), scores: Array(base.players).fill(0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type === "stroke") {
      if (player !== drawerOf(s)) return { ok: false, reason: "かくのは、かく人だけです" };
      if (s.strokes.length >= MAX_STROKES) return { ok: false, reason: "もうかけません" };
      const p = a.points;
      if (!Array.isArray(p) || p.length < 2 || p.length > MAX_POINTS * 2 || p.length % 2 || !p.every((v) => Number.isInteger(v) && v >= 0 && v <= SIZE))
        return { ok: false, reason: "その線はかけません" };
      return { ok: true, state: { ...s, strokes: [...s.strokes, p] } };
    }
    if (a?.type !== "answer" || player === drawerOf(s) || s.answers[player] !== undefined) return { ok: false, reason: "その操作はできません" };
    if (a.choice !== null && (!Number.isInteger(a.choice) || a.choice < 0 || a.choice >= CHOICES)) return { ok: false, reason: "その答えは選べません" };
    if (!Number.isFinite(a.ms) || a.ms < 0) return { ok: false, reason: "その操作はできません" };
    const answers = s.answers.map((v, i) => (i === player ? (a.choice === null ? null : { choice: a.choice, ms: Math.round(a.ms) }) : v));
    const next = { ...s, answers };
    return { ok: true, state: guessers(next).every((i) => answers[i] !== undefined) ? finishRound(next) : next };
  },
  getTurn: () => -1,
  getActors: (s) =>
    isOver(s) ? [] : [...(s.strokes.length < MAX_STROKES ? [drawerOf(s)] : []), ...guessers(s).filter((i) => s.answers[i] === undefined)].sort((a, b) => a - b),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "点の合計") : null),
  // CPU（テスト用）：かく人は線を1本、答える人はたまに当てる
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (p === drawerOf(s)) {
      const x = Math.floor(rand() * 900);
      const y = Math.floor(rand() * 900);
      return { type: "stroke", points: [x, y, x + 60, y + 40] };
    }
    const q = quizOf(s.seed, s.round);
    return { type: "answer", choice: rand() < 0.6 ? q.answer : Math.floor(rand() * CHOICES), ms: Math.floor(rand() * 20000) };
  },
});

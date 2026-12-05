import { pick } from "../../platform/kit/cpu";
import { labelOf } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * にせものアーティスト：みんなで1まいの絵を1筆ずつかく。1人だけお題を知らない「にせもの」がまじっている。
 * 2周かいたら、みんなでにせものを当てる。当てられたにせものは、お題を当てられたら逆転勝ち。
 * 人どうしで遊ぶゲーム（3〜4人。CPU はいない）。cpuAction はテスト用
 */

/**
 * お題（テーマごと。にせものにはテーマだけ見える）。
 * 一筆目でお題がわからないように、形や見た目のにた12こをテーマにまとめる（まるいもの・ほそながいもの など）
 */
export const THEMES: { theme: string; words: string[] }[] = [
  { theme: "まるいもの", words: ["ボール", "とけい", "ドーナツ", "たいよう", "ピザ", "タイヤ", "コイン", "ボタン", "おさら", "めだまやき", "せんぷうき", "ハンドル"] },
  { theme: "ほそながいもの", words: ["えんぴつ", "かさ", "はぶらし", "ストロー", "つりざお", "バット", "ろうそく", "ほうき", "おはし", "ものさし", "へび", "マッチ"] },
  { theme: "しかくいもの", words: ["テレビ", "ほん", "まど", "ドア", "れいぞうこ", "とうふ", "カレンダー", "ランドセル", "はこ", "パソコン", "しょくパン", "サイコロ"] },
  { theme: "4本あしのどうぶつ", words: ["いぬ", "ねこ", "うま", "うし", "ぶた", "ひつじ", "きつね", "たぬき", "しか", "くま", "ライオン", "とら"] },
  { theme: "はねのあるいきもの", words: ["すずめ", "からす", "はと", "ふくろう", "にわとり", "あひる", "ちょうちょ", "とんぼ", "はち", "か", "てんとうむし", "こうもり"] },
  { theme: "みにつけるもの", words: ["ぼうし", "ヘルメット", "めがね", "マスク", "マフラー", "てぶくろ", "くつ", "くつした", "ネクタイ", "ゆびわ", "リュック", "エプロン"] },
  { theme: "あまいおやつ", words: ["ケーキ", "プリン", "クッキー", "あめ", "チョコレート", "アイス", "わたあめ", "だんご", "ホットケーキ", "ゼリー", "パフェ", "どらやき"] },
  { theme: "たてもの", words: ["がっこう", "びょういん", "おしろ", "おてら", "じんじゃ", "えき", "タワー", "ビル", "いえ", "ホテル", "けいさつしょ", "こや"] },
  { theme: "どうぐ", words: ["はさみ", "かなづち", "のこぎり", "ドライバー", "ほうちょう", "フライパン", "おたま", "じょうろ", "スコップ", "バケツ", "ちりとり", "せんたくばさみ"] },
  { theme: "やさい", words: ["にんじん", "だいこん", "なす", "きゅうり", "トマト", "たまねぎ", "じゃがいも", "かぼちゃ", "キャベツ", "ピーマン", "ブロッコリー", "とうもろこし"] },
  { theme: "がっき", words: ["ピアノ", "ギター", "たいこ", "ふえ", "ラッパ", "バイオリン", "カスタネット", "すず", "ハーモニカ", "もっきん", "トライアングル", "シンバル"] },
  { theme: "タイヤのあるのりもの", words: ["くるま", "バス", "トラック", "タクシー", "パトカー", "きゅうきゅうしゃ", "しょうぼうしゃ", "バイク", "じてんしゃ", "ブルドーザー", "ショベルカー", "ダンプカー"] },
];

/** 1人が何回かくか */
export const ROUNDS = 2;
/** 1本の線の点の数の上限・座標の大きさ（0〜SIZE） */
export const MAX_POINTS = 240;
export const SIZE = 1000;
/** にせものがお題を当てるときの、えらぶことばの数 */
const GUESS_CHOICES = 8;

export type Stroke = { seat: number; points: number[] };
export interface FakeState {
  players: number;
  names: string[];
  theme: string;
  word: string;
  fake: number;
  /** かく順（席の番号）。にせものは最初にしない */
  order: number[];
  strokes: Stroke[];
  /** 当てる（votes[席] = にせものだと思う席。まだなら -1） */
  votes: number[];
  /** にせものがお題を当てるときのことば */
  choices: string[];
  /** にせものの答え（まだなら null） */
  guess: string | null;
}
export type FakeAction = { type: "stroke"; points: number[] } | { type: "vote"; seat: number } | { type: "guess"; word: string };

export type Phase = "draw" | "vote" | "guess" | "over";

export const drawsTotal = (s: FakeState) => s.players * ROUNDS;
export const drawerOf = (s: FakeState) => (s.strokes.length < drawsTotal(s) ? s.order[s.strokes.length % s.players] : -1);

/** いちばん票を集めた席（同じ票数がいたら -1：にせものは見つからなかった） */
export function accused(s: FakeState): number {
  const count = Array(s.players).fill(0);
  for (const v of s.votes) if (v >= 0) count[v]++;
  const max = Math.max(...count);
  const top = count.flatMap((c, i) => (c === max ? [i] : []));
  return top.length === 1 ? top[0] : -1;
}

export function phaseOf(s: FakeState): Phase {
  if (s.strokes.length < drawsTotal(s)) return "draw";
  if (s.votes.some((v) => v < 0)) return "vote";
  if (accused(s) === s.fake && s.guess === null) return "guess";
  return "over";
}

/** にせものの勝ちか（見つからなかった、または見つかってもお題を当てた） */
export const fakeWins = (s: FakeState) => accused(s) !== s.fake || s.guess === s.word;

/** 線の点（x, y のならび）をたしかめる */
function cleanPoints(p: unknown): number[] | null {
  if (!Array.isArray(p) || p.length < 2 || p.length % 2 !== 0 || p.length > MAX_POINTS * 2) return null;
  return p.every((v) => Number.isInteger(v) && v >= 0 && v <= SIZE) ? (p as number[]) : null;
}

export const rules = defineRules<FakeState, FakeAction, Record<string, never>>({
  id: "fakeartist",
  name: "にせものアーティスト",
  category: "words",
  description: "みんなで1まいの絵を1筆ずつかく。でも1人だけ、お題を知らない「にせもの」がいる。にせものを見つけよう（3〜4人。人どうしで遊ぶゲーム）",
  howToPlay: [
    "はじめに、みんなにお題が出ます（例：まるいもの「とけい」）。でも1人だけ「にせもの」には、テーマ（まるいもの）しか出ません。",
    "順番に、1まいの絵に線を1本ずつかきます（指をはなすまでが1本。かきなおしてから「この線でOK」）。2周したらおしまい。",
    "お題を知っている人は、にせものにお題がばれないように、でも仲間にはわかるようにかこう。にせものは、知っているふりをしてかこう。",
    "かきおわったら、みんなで同時に「にせものはだれか」をえらびます。いちばん多くえらばれた人がにせものなら、にせものはつかまります（同じ数ならつかまりません）。",
    "つかまったにせものは、お題を当てられたら逆転勝ち。にせものがつかまらなかったときも、にせものの勝ちです。",
    "CPU は入れられません。部屋の3〜4人で遊んでね。",
  ],
  minPlayers: 3,
  maxPlayers: 4,
  usesNames: true,
  playerNames: ["オレンジ", "あお", "ピンク", "みどり"],
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const rand = seededRandom(seed);
    const n = Math.max(3, Math.min(4, players));
    const t = THEMES[Math.floor(rand() * THEMES.length)];
    const word = t.words[Math.floor(rand() * t.words.length)];
    const fake = Math.floor(rand() * n);
    const first = (fake + 1 + Math.floor(rand() * (n - 1))) % n;
    const order = Array.from({ length: n }, (_, i) => (first + i) % n);
    const others = shuffled(t.words.filter((w) => w !== word), rand).slice(0, GUESS_CHOICES - 1);
    return {
      players: n,
      names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
      theme: t.theme,
      word,
      fake,
      order,
      strokes: [],
      votes: Array(n).fill(-1),
      choices: shuffled([word, ...others], rand),
      guess: null,
    };
  },
  applyAction: (s, a, player) => {
    const phase = phaseOf(s);
    if (phase === "over") return { ok: false, reason: "ゲームはもう終わっています" };
    if (!a || typeof a !== "object") return { ok: false, reason: "その操作はできません" };
    if (a.type === "stroke") {
      if (phase !== "draw") return { ok: false, reason: "もう絵はかけません" };
      if (player !== drawerOf(s)) return { ok: false, reason: "あなたの番ではありません" };
      const points = cleanPoints(a.points);
      if (!points) return { ok: false, reason: "その線はかけません" };
      return { ok: true, state: { ...s, strokes: [...s.strokes, { seat: player, points }] } };
    }
    if (a.type === "vote") {
      if (phase !== "vote") return { ok: false, reason: "今はえらべません" };
      if (s.votes[player] >= 0) return { ok: false, reason: "もうえらびました" };
      if (!Number.isInteger(a.seat) || a.seat < 0 || a.seat >= s.players || a.seat === player) return { ok: false, reason: "その人はえらべません" };
      return { ok: true, state: { ...s, votes: s.votes.map((v, i) => (i === player ? a.seat : v)) } };
    }
    if (a.type === "guess") {
      if (phase !== "guess") return { ok: false, reason: "今は答えられません" };
      if (player !== s.fake) return { ok: false, reason: "答えるのはにせものです" };
      if (!s.choices.includes(a.word)) return { ok: false, reason: "そのことばはえらべません" };
      return { ok: true, state: { ...s, guess: a.word } };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  getTurn: (s) => {
    const phase = phaseOf(s);
    return phase === "draw" ? drawerOf(s) : phase === "guess" ? s.fake : -1;
  },
  getActors: (s) => {
    const phase = phaseOf(s);
    if (phase === "draw") return [drawerOf(s)];
    if (phase === "vote") return s.votes.flatMap((v, i) => (v < 0 ? [i] : []));
    if (phase === "guess") return [s.fake];
    return [];
  },
  getResult: (s) => {
    if (phaseOf(s) !== "over") return null;
    const fakeName = labelOf(s.names, s.fake);
    const caught = accused(s) === s.fake;
    const win = fakeWins(s);
    const reason = !caught
      ? `にせものは${fakeName}でした。つかまらずに、にげきり！`
      : win
        ? `にせものの${fakeName}がつかまったけど、お題「${s.word}」を当てて逆転！`
        : `にせものの${fakeName}をつかまえた！（にせものの答えは「${s.guess}」）`;
    const winners = win ? [s.fake] : Array.from({ length: s.players }, (_, i) => i).filter((i) => i !== s.fake);
    const details = [
      `お題：${s.theme}「${s.word}」`,
      ...s.votes.map((v, i) => `${labelOf(s.names, i)} → ${labelOf(s.names, v)}`),
    ];
    return { winner: winners.length === 1 ? winners[0] : null, winners, reason, details };
  },
  // テスト用：まっすぐな線をかく・ランダムにえらぶ
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const phase = phaseOf(s);
    if (phase === "vote") return { type: "vote", seat: pick(Array.from({ length: s.players }, (_, i) => i).filter((i) => i !== p), rand) };
    if (phase === "guess") return { type: "guess", word: pick(s.choices, rand) };
    const r = () => Math.floor(rand() * SIZE);
    return { type: "stroke", points: [r(), r(), r(), r()] };
  },
});

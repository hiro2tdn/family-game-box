import { pick } from "../../platform/kit/cpu";
import { labelOf, partlyChosen } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { HIDDEN, hideAll } from "../../platform/kit/hide";
import { defineRules } from "../../platform/types";

/**
 * にせものアーティスト：みんなで1枚の絵を1筆ずつかく。1人だけお題を知らない「にせもの」がまじっている。
 * 2周かいたら、みんなでにせものを当てる。当てられたにせものは、お題を当てられたら逆転勝ち。
 * 人どうしで遊ぶゲーム（3〜4人。CPU はいない）。cpuAction はテスト用
 */

/**
 * お題（テーマごと。にせものにはテーマだけ見える）。
 * 1つの絵にしにくい「場所・仕事・動き・行事」などにして、最初の人も何をかくかなやむくらいにする
 * （形のはっきりしたものだと、一筆目でお題やテーマが分かってしまうため）
 */
export const THEMES: { theme: string; words: string[] }[] = [
  { theme: "場所", words: ["病院", "保育園", "遊園地", "動物園", "図書館", "スーパー", "駅", "公園", "水族館", "キャンプ場", "空港", "お祭り"] },
  { theme: "お仕事", words: ["お医者さん", "警察官", "消防士", "パン屋さん", "先生", "運転手", "大工", "コック", "歯医者さん", "郵便屋さん", "農家", "宇宙飛行士"] },
  { theme: "動き", words: ["走る", "泳ぐ", "寝る", "踊る", "泣く", "笑う", "転ぶ", "ジャンプ", "投げる", "隠れる", "怒る", "くしゃみ"] },
  { theme: "行事", words: ["お正月", "節分", "ひな祭り", "こどもの日", "七夕", "夏祭り", "ハロウィン", "クリスマス", "誕生日", "運動会", "お月見", "花火"] },
  { theme: "スポーツ", words: ["サッカー", "野球", "水泳", "テニス", "スキー", "相撲", "マラソン", "バスケットボール", "卓球", "ゴルフ", "スケート", "空手"] },
  { theme: "一日のこと", words: ["朝ごはん", "歯みがき", "着がえ", "お風呂", "昼寝", "お買い物", "散歩", "お掃除", "洗濯", "宿題", "おやつ", "夢"] },
  { theme: "学校のこと", words: ["入学式", "給食", "授業", "休み時間", "遠足", "卒業式", "避難訓練", "掃除当番", "体育", "保健室", "夏休み", "席替え"] },
  { theme: "昔話", words: ["桃太郎", "浦島太郎", "かぐや姫", "金太郎", "さるかに合戦", "かさじぞう", "鶴の恩返し", "一寸法師", "花さかじいさん", "おむすびころりん", "舌切りすずめ", "かちかち山"] },
  { theme: "遊び", words: ["かくれんぼ", "鬼ごっこ", "なわとび", "砂遊び", "積み木", "おままごと", "かるた", "シャボン玉", "たこあげ", "ブランコ", "影ふみ", "あやとり"] },
  { theme: "気持ち", words: ["うれしい", "悲しい", "怖い", "びっくり", "眠い", "恥ずかしい", "おなかすいた", "暑い", "寒い", "痛い", "疲れた", "わくわく"] },
  { theme: "音", words: ["拍手", "いびき", "サイレン", "足音", "鐘の音", "花火の音", "セミの声", "ドアのノック", "波の音", "風鈴", "ピンポン", "おなかの音"] },
  { theme: "ふしぎなもの", words: ["おばけ", "忍者", "魔法使い", "かっぱ", "天狗", "ドラゴン", "宇宙人", "鬼", "人魚", "サンタクロース", "妖精", "透明人間"] },
];

/** 1人が何回かくか */
export const ROUNDS = 2;
/** 1本の線の点の数の上限・座標の大きさ（0〜SIZE） */
export const MAX_POINTS = 240;
export const SIZE = 1000;
/** にせものがお題を当てるときの、選ぶ言葉の数 */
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
  /** にせものがお題を当てるときの言葉 */
  choices: string[];
  /** にせものの答え（まだなら null） */
  guess: string | null;
}
export type FakeAction = { type: "stroke"; points: number[] } | { type: "vote"; seat: number } | { type: "guess"; word: string };

export type Phase = "draw" | "vote" | "guess" | "over";

export const drawsTotal = (s: FakeState) => s.players * ROUNDS;
export const drawerOf = (s: FakeState) => (s.strokes.length < drawsTotal(s) ? s.order[s.strokes.length % s.players] : -1);

/** 一番票を集めた席（同じ票数がいたら -1：にせものは見つからなかった） */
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

/** 線の点（x, y の並び）を確かめる */
function cleanPoints(p: unknown): number[] | null {
  if (!Array.isArray(p) || p.length < 2 || p.length % 2 !== 0 || p.length > MAX_POINTS * 2) return null;
  return p.every((v) => Number.isInteger(v) && v >= 0 && v <= SIZE) ? (p as number[]) : null;
}

export const rules = defineRules<FakeState, FakeAction, Record<string, never>>({
  id: "fakeartist",
  name: "にせものアーティスト",
  category: "words",
  description: "みんなで1枚の絵を1筆ずつかく。でも1人だけ、お題を知らない「にせもの」がいる。にせものを見つけよう",
  howToPlay: [
    "最初に、みんなにお題が出ます（例：場所「遊園地」）。でも1人だけ「にせもの」には、テーマ（場所）しか出ません。",
    "順番に、1枚の絵に線を1本ずつかきます（指をはなすまでが1本。かきなおしてから「この線でOK」）。2周したらおしまい。",
    "お題を知っている人は、にせものにお題がばれないように、でも仲間には分かるようにかこう。にせものは、知っているふりをしてかこう。",
    "かきおわったら、みんなで同時に「にせものはだれか」を選びます。一番多くえらばれた人がにせものなら、にせものはつかまります（同じ数ならつかまりません）。",
    "つかまったにせものは、お題を当てられたら逆転勝ち。にせものがつかまらなかったときも、にせものの勝ちです。",
  ],
  minPlayers: 3,
  maxPlayers: 4,
  usesNames: true,
  playerNames: ["オレンジ", "青", "ピンク", "緑"],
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
      if (player !== drawerOf(s)) return { ok: false, reason: "まだ番ではありません" };
      const points = cleanPoints(a.points);
      if (!points) return { ok: false, reason: "その線はかけません" };
      return { ok: true, state: { ...s, strokes: [...s.strokes, { seat: player, points }] } };
    }
    if (a.type === "vote") {
      if (phase !== "vote") return { ok: false, reason: "今は選べません" };
      if (s.votes[player] >= 0) return { ok: false, reason: "もうえらびました" };
      if (!Number.isInteger(a.seat) || a.seat < 0 || a.seat >= s.players || a.seat === player) return { ok: false, reason: "その人は選べません" };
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
  // にせものには、お題を隠す（答えの言葉のこうほは、つかまって当てるときだけ見える）。
  // ほかの人には、だれがにせものかを、つかまるまで隠す
  view: (s, seat) => {
    const phase = phaseOf(s);
    if (phase === "over") return s;
    if (seat >= 0 && seat === s.fake) return { ...s, word: "", choices: phase === "guess" ? s.choices : hideAll(s.choices, "") };
    return { ...s, fake: phase === "guess" ? s.fake : HIDDEN, choices: hideAll(s.choices, "") };
  },
  // だれを選んだかは、みんなが選ぶまでサーバーが預かる
  secretChoices: (s) => phaseOf(s) === "vote" && partlyChosen(s.votes.map((v) => v >= 0)),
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
      ? `にせものは${fakeName}でした。つかまらずに、逃げきり！`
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
  // テスト用：まっすぐな線をかく・ランダムに選ぶ
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const phase = phaseOf(s);
    if (phase === "vote") return { type: "vote", seat: pick(Array.from({ length: s.players }, (_, i) => i).filter((i) => i !== p), rand) };
    if (phase === "guess") return { type: "guess", word: pick(s.choices, rand) };
    const r = () => Math.floor(rand() * SIZE);
    return { type: "stroke", points: [r(), r(), r(), r()] };
  },
});

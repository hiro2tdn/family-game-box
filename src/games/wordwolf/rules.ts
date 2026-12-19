import { pick } from "../../platform/kit/cpu";
import { labelOf, partlyChosen } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { HIDDEN, hideAll } from "../../platform/kit/hide";
import { defineRules } from "../../platform/types";

/**
 * ことばの人狼：みんなにお題が出るけど、1人（人狼）だけ少し違うお題。だれも人狼かどうかは知らされない。
 * 話し合って、みんなで同時に「人狼はだれか」を投票。一番多く選ばれた人が人狼なら、人狼はつかまる（同じ数ならつかまらない）。
 * つかまった人狼は、みんなのお題を当てられたら逆転勝ち。人どうしで遊ぶゲーム（3〜4人。CPU はいない）。cpuAction はテスト用
 */

/** お題の組（似ているけど少し違うもの） */
export const PAIRS: [string, string][] = [
  ["ラーメン", "うどん"],
  ["カレー", "シチュー"],
  ["おにぎり", "サンドイッチ"],
  ["お寿司", "焼肉"],
  ["ケーキ", "パフェ"],
  ["アイスクリーム", "かき氷"],
  ["りんご", "みかん"],
  ["いちご", "さくらんぼ"],
  ["コーヒー", "紅茶"],
  ["犬", "猫"],
  ["パンダ", "コアラ"],
  ["ライオン", "トラ"],
  ["海", "プール"],
  ["山", "川"],
  ["夏休み", "冬休み"],
  ["遊園地", "動物園"],
  ["図書館", "本屋さん"],
  ["コンビニ", "スーパー"],
  ["電車", "バス"],
  ["飛行機", "新幹線"],
  ["自転車", "スケートボード"],
  ["サッカー", "野球"],
  ["テニス", "卓球"],
  ["スキー", "スケート"],
  ["誕生日", "クリスマス"],
  ["お正月", "大みそか"],
  ["ピアノ", "ギター"],
  ["テレビ", "スマホ"],
  ["カメラ", "ビデオ"],
  ["傘", "レインコート"],
  ["朝ごはん", "晩ごはん"],
  ["お風呂", "シャワー"],
  ["歯みがき", "顔洗い"],
  ["雪だるま", "かまくら"],
  ["花火", "お祭り"],
  ["キャンプ", "バーベキュー"],
];

/** 話し合いの目安（秒）。画面に残り時間を出すだけで、決まりではない */
export const TALK_SECONDS = 180;
/** 人狼がお題を当てるときの、選ぶ言葉の数 */
const GUESS_CHOICES = 6;

export interface WolfState {
  players: number;
  names: string[];
  /** みんなのお題・人狼のお題 */
  word: string;
  wolfWord: string;
  wolf: number;
  /** votes[席] = 人狼だと思う席（まだなら -1） */
  votes: number[];
  choices: string[];
  guess: string | null;
}
export type WolfAction = { type: "vote"; seat: number } | { type: "guess"; word: string };
export type Phase = "talk" | "guess" | "over";

/** 一番票を集めた席（同じ票数がいたら -1） */
export function accused(s: WolfState): number {
  const count = Array(s.players).fill(0);
  for (const v of s.votes) if (v >= 0) count[v]++;
  const max = Math.max(...count);
  const top = count.flatMap((c, i) => (c === max ? [i] : []));
  return top.length === 1 ? top[0] : -1;
}
export function phaseOf(s: WolfState): Phase {
  if (s.votes.some((v) => v < 0)) return "talk";
  if (accused(s) === s.wolf && s.guess === null) return "guess";
  return "over";
}
export const wolfWins = (s: WolfState) => accused(s) !== s.wolf || s.guess === s.word;
export const wordOf = (s: WolfState, seat: number) => (seat === s.wolf ? s.wolfWord : s.word);

export const rules = defineRules<WolfState, WolfAction, Record<string, never>>({
  id: "wordwolf",
  name: "ことばの人狼",
  category: "words",
  description: "みんなにお題が出るけど、1人だけ少し違うお題の「人狼」がいる。話し合って人狼を見つけよう",
  howToPlay: [
    "みんなにお題が出ます（例：ラーメン）。でも1人だけ「人狼」には少し違うお題（例：うどん）が出ます。自分が人狼かどうかは、だれにも分かりません。",
    "お題の名前は言わずに、お題について話し合います（「よく食べる？」「熱い？」など）。話がかみ合わない人が人狼かも。",
    "話し合ったら、みんな同時に「人狼はだれか」を選びます。一番多く選ばれた人が人狼なら、人狼はつかまります（同じ数ならつかまりません）。",
    "つかまった人狼は、みんなのお題を当てられたら逆転勝ち。人狼がつかまらなかったときも、人狼の勝ちです。",
    "顔を合わせるか、電話をつないで遊んでね。",
  ],
  minPlayers: 3,
  maxPlayers: 4,
  usesNames: true,
  playerNames: ["オレンジ", "青", "ピンク", "緑"],
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const rand = seededRandom(seed);
    const n = Math.max(3, Math.min(4, players));
    const k = Math.floor(rand() * PAIRS.length);
    const flip = rand() < 0.5;
    const word = PAIRS[k][flip ? 1 : 0];
    const wolfWord = PAIRS[k][flip ? 0 : 1];
    const wolf = Math.floor(rand() * n);
    const others = shuffled(PAIRS.filter((_, i) => i !== k).flat(), rand).slice(0, GUESS_CHOICES - 2);
    return {
      players: n,
      names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
      word,
      wolfWord,
      wolf,
      votes: Array(n).fill(-1),
      choices: shuffled([word, wolfWord, ...others], rand),
      guess: null,
    };
  },
  applyAction: (s, a, player) => {
    const phase = phaseOf(s);
    if (phase === "over") return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type === "vote") {
      if (phase !== "talk") return { ok: false, reason: "今は選べません" };
      if (s.votes[player] >= 0) return { ok: false, reason: "もう選びました" };
      if (!Number.isInteger(a.seat) || a.seat < 0 || a.seat >= s.players || a.seat === player) return { ok: false, reason: "その人は選べません" };
      return { ok: true, state: { ...s, votes: s.votes.map((v, i) => (i === player ? a.seat : v)) } };
    }
    if (a?.type === "guess") {
      if (phase !== "guess") return { ok: false, reason: "今は答えられません" };
      if (player !== s.wolf) return { ok: false, reason: "答えるのは人狼です" };
      if (!s.choices.includes(a.word)) return { ok: false, reason: "その言葉は選べません" };
      return { ok: true, state: { ...s, guess: a.word } };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  // 自分のお題だけ見える（word に入れる）。だれが人狼かは、つかまるまで隠す（人狼も自分が人狼だと知らない）。
  // 人狼がつかまったら、人狼には自分のお題と、答えの言葉のこうほだけ見える
  view: (s, seat) => {
    const phase = phaseOf(s);
    if (phase === "over") return s;
    const own = seat >= 0 && seat < s.players ? wordOf(s, seat) : "";
    if (phase === "talk") return { ...s, word: own, wolfWord: "", wolf: HIDDEN, choices: hideAll(s.choices, "") };
    return seat === s.wolf ? { ...s, word: "" } : { ...s, word: own, wolfWord: "", choices: hideAll(s.choices, "") };
  },
  getTurn: (s) => (phaseOf(s) === "guess" ? s.wolf : -1),
  // だれを選んだかは、みんなが選ぶまでサーバーが預かる
  secretChoices: (s) => phaseOf(s) === "talk" && partlyChosen(s.votes.map((v) => v >= 0)),
  getActors: (s) => {
    const phase = phaseOf(s);
    if (phase === "talk") return s.votes.flatMap((v, i) => (v < 0 ? [i] : []));
    if (phase === "guess") return [s.wolf];
    return [];
  },
  getResult: (s) => {
    if (phaseOf(s) !== "over") return null;
    const wolfName = labelOf(s.names, s.wolf);
    const caught = accused(s) === s.wolf;
    const win = wolfWins(s);
    const reason = !caught
      ? `人狼は${wolfName}でした。つかまらずに、逃げきり！`
      : win
        ? `人狼の${wolfName}がつかまったけど、お題「${s.word}」を当てて逆転！`
        : `人狼の${wolfName}をつかまえた！（人狼の答えは「${s.guess}」）`;
    const winners = win ? [s.wolf] : Array.from({ length: s.players }, (_, i) => i).filter((i) => i !== s.wolf);
    const details = [`みんなのお題：「${s.word}」　人狼のお題：「${s.wolfWord}」`, ...s.votes.map((v, i) => `${labelOf(s.names, i)} → ${labelOf(s.names, v)}`)];
    return { winner: winners.length === 1 ? winners[0] : null, winners, reason, details };
  },
  // テスト用：ランダムに選ぶ
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (phaseOf(s) === "guess") return { type: "guess", word: pick(s.choices, rand) };
    return { type: "vote", seat: pick(Array.from({ length: s.players }, (_, i) => i).filter((i) => i !== p), rand) };
  },
});

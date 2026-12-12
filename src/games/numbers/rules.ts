import { DUO_HOWTO, duoBase, duoRules, other, type DuoBase } from "../../platform/kit/duo";
import { pick, pickBest } from "../../platform/kit/cpu";
import { labelOf } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * 数当てバトル（ヒット・アンド・ブロー）：おたがいに、違う3つの数字（1〜9）の秘密の数を決める。
 * 順番に相手の数をよそうして、場所も数字も合っていれば「ヒット」、数字だけ合っていれば「ブロー」を教えてもらう。
 * 先にぴったり当てた人の勝ち（あとの人にも、同じ回数のチャンスがある）
 */
export const LEN = 3;
export const MAX_GUESSES = 12;

export type Guess = { digits: number[]; hit: number; blow: number };
export interface NumbersState extends DuoBase {
  /** 秘密の数（まだなら null） */
  secrets: (number[] | null)[];
  /** guesses[席] = その席が相手の数をよそうした記録 */
  guesses: Guess[][];
  turn: number;
  winner: number | null;
}
export type NumbersAction = { type: "secret"; digits: number[] } | { type: "guess"; digits: number[] };

export const judge = (secret: number[], digits: number[]) => ({
  hit: digits.filter((d, i) => secret[i] === d).length,
  blow: digits.filter((d, i) => secret[i] !== d && secret.includes(d)).length,
});
const validDigits = (d: unknown): d is number[] =>
  Array.isArray(d) && d.length === LEN && d.every((x) => Number.isInteger(x) && x >= 1 && x <= 9) && new Set(d).size === LEN;
const solved = (g: Guess[]) => g.some((x) => x.hit === LEN);
export const ready = (s: NumbersState) => s.secrets.every((x) => x !== null);

/** 勝ち負け：席0 が当てたら、席1 にも同じ回数のチャンスをあげてから決める */
function decide(s: NumbersState): number | null {
  const [a, b] = [solved(s.guesses[0]), solved(s.guesses[1])];
  if (s.guesses[0].length !== s.guesses[1].length) return null;
  if (a && b) return -1;
  if (a) return 0;
  if (b) return 1;
  return s.guesses[1].length >= MAX_GUESSES ? -1 : null;
}

/** 今までの答えに合う、相手の秘密の数のこうほ */
export function candidates(g: Guess[]): number[][] {
  const out: number[][] = [];
  for (let a = 1; a <= 9; a++)
    for (let b = 1; b <= 9; b++)
      for (let c = 1; c <= 9; c++) {
        if (a === b || b === c || a === c) continue;
        const d = [a, b, c];
        if (g.every((x) => {
          const j = judge(d, x.digits);
          return j.hit === x.hit && j.blow === x.blow;
        }))
          out.push(d);
      }
  return out;
}

/** 秘密の数になりうる、全部の数 */
const ALL = candidates([]);

/** d をよそうしたとき、残るこうほの数の見こみ（返ってくる答えごとの残りの数の2乗の和。小さいほどよくしぼれる） */
function spread(list: number[][], d: number[]): number {
  const count = new Map<number, number>();
  for (const x of list) {
    const j = judge(x, d);
    const k = j.hit * 10 + j.blow;
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  let sum = 0;
  for (const n of count.values()) sum += n * n;
  return sum;
}

export const rules = defineRules<NumbersState, NumbersAction, Record<string, never>>({
  id: "numbers",
  name: "数当てバトル",
  ...duoRules(),
  description: "相手がかくした3けたの数を、ヒントをたよりに当てっこする。先にぴったり当てた人の勝ち",
  howToPlay: [
    "最初に、1〜9の違う数字を3つ選んで、秘密の数を決めます（例：3・7・1）。相手には見えません。",
    "順番に、相手の秘密の数をよそうします。",
    "数字も場所も合っているものは「ヒット」、数字は合っているけど場所が違うものは「ブロー」として、いくつあったかが出ます。",
    "3ヒット（ぴったり）で当たり。先に当てた人の勝ちです。あとの人が同じ回数で当てたら引き分け。",
    `${MAX_GUESSES}回ずつで決まらなければ引き分けです。`,
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({ ...duoBase(names), secrets: [null, null], guesses: [[], []], turn: 0, winner: null }),
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (!a || (a.type !== "secret" && a.type !== "guess")) return { ok: false, reason: "その操作はできません" };
    if (!validDigits(a.digits)) return { ok: false, reason: "違う数字を3つ選んでね" };
    if (a.type === "secret") {
      if (s.secrets[player]) return { ok: false, reason: "秘密の数はもう決めました" };
      return { ok: true, state: { ...s, secrets: s.secrets.map((x, i) => (i === player ? [...a.digits] : x)) } };
    }
    if (!ready(s)) return { ok: false, reason: "みんなが秘密の数を決めるのを待ってね" };
    if (player !== s.turn) return { ok: false, reason: "まだ番ではありません" };
    const j = judge(s.secrets[other(player)]!, a.digits);
    const guesses = s.guesses.map((g, i) => (i === player ? [...g, { digits: [...a.digits], ...j }] : g));
    const next = { ...s, guesses, turn: other(player) };
    return { ok: true, state: { ...next, winner: decide(next) } };
  },
  getTurn: (s) => (s.winner !== null ? -1 : ready(s) ? s.turn : -1),
  getActors: (s) => (s.winner !== null ? [] : ready(s) ? [s.turn] : s.secrets.flatMap((x, i) => (x ? [] : [i]))),
  getResult: (s) => {
    if (s.winner === null) return null;
    const details = [0, 1].map((p) => `${labelOf(s.names, p)}の秘密の数：${s.secrets[p]!.join("")}`);
    if (s.winner === -1) return { winner: null, reason: solved(s.guesses[0]) ? "2人とも同じ回数で当てた" : `${MAX_GUESSES}回で当たらなかった`, details };
    return { winner: s.winner, reason: `${labelOf(s.names, s.winner)}が${s.guesses[s.winner].length}回めで当てた`, details };
  },
  // 弱い：最後の2回のヒントだけ覚えている。普通：全部のヒントに合う数から選ぶ。強い：こうほが一番よくしぼれる数を選ぶ
  cpuAction: (s, p, seed, level) => {
    const rand = seededRandom(seed);
    if (!s.secrets[p]) return { type: "secret", digits: shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], rand).slice(0, LEN) };
    if (level === 0) return { type: "guess", digits: pick(candidates(s.guesses[p].slice(-2)), rand) };
    const list = candidates(s.guesses[p]);
    if (level === 1 || list.length <= 2 || list.length === ALL.length) return { type: "guess", digits: pick(list, rand) };
    // こうほでない数も、よくしぼれるなら選ぶ（同じくらいなら、当たるかもしれないこうほを選ぶ）
    const isCandidate = (d: number[]) => list.some((x) => x.every((v, i) => v === d[i]));
    return { type: "guess", digits: pickBest(ALL, (d) => -spread(list, d) + (isCandidate(d) ? 0.5 : 0), rand) };
  },
});

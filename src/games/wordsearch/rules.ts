import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { KANA, wordsOfLength } from "../../platform/kit/words";
import { hideSeed } from "../../platform/kit/hide";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * 言葉探し（取り合い）：みんなで同じマスから、かくれた言葉を探す（横は左から右、縦は上から下）。
 * 先に見つけた人のもの（言葉の長さが点）。全部見つかるか、TIME 秒たつ（みんなの画面が「終わり」を送る）と終わり
 */
export const SIZE = 7;
export const TIME = 90;
export const COUNT = 7;
export interface Placed {
  word: string;
  cells: number[];
}
export interface Puzzle {
  grid: string[];
  words: Placed[];
}
export function puzzleOf(seed: number): Puzzle {
  const rand = seededRandom(seed);
  const grid: string[] = Array(SIZE * SIZE).fill("");
  const words: Placed[] = [];
  for (const w of shuffled(wordsOfLength(3, 5), rand)) {
    if (words.length >= COUNT) break;
    // 置ける場所を探す（文字が重なるときは同じ文字ならよい）
    const spots: number[][] = [];
    for (const dir of [1, SIZE]) {
      for (let start = 0; start < SIZE * SIZE; start++) {
        const r = Math.floor(start / SIZE);
        const c = start % SIZE;
        if (dir === 1 && c + w.word.length > SIZE) continue;
        if (dir === SIZE && r + w.word.length > SIZE) continue;
        const cells = [...w.word].map((_x, k) => start + k * dir);
        if (cells.every((i, k) => grid[i] === "" || grid[i] === w.word[k])) spots.push(cells);
      }
    }
    if (!spots.length || words.some((p) => p.word === w.word)) continue;
    const cells = spots[Math.floor(rand() * spots.length)];
    cells.forEach((i, k) => (grid[i] = w.word[k]));
    words.push({ word: w.word, cells });
  }
  for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = KANA[Math.floor(rand() * KANA.length)];
  return { grid, words };
}
export interface WordsearchState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** マスの文字（puzzleOf。みんな同じ） */
  grid: string[];
  /** 探す言葉 */
  words: string[];
  /** 言葉ごとの、マス（見つけたら見つけたところ。まだの言葉は、ゲームの途中は隠す：[]） */
  cells: number[][];
  /** 言葉ごとの、見つけた席（まだなら -1） */
  owner: number[];
  /** 時間切れを送った席 */
  done: boolean[];
}
/** find：言葉の最初の文字のマス from と、最後の文字のマス to */
export type WordsearchAction = { type: "find"; from: number; to: number } | { type: "stop" };

/** from から to まで（横は左から右、縦は上から下）のマス。まっすぐ並んでいなければ null */
export function lineOf(from: number, to: number): number[] | null {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= SIZE * SIZE || to >= SIZE * SIZE || to <= from) return null;
  const dir = Math.floor(from / SIZE) === Math.floor(to / SIZE) ? 1 : (to - from) % SIZE === 0 ? SIZE : 0;
  if (!dir) return null;
  return Array.from({ length: (to - from) / dir + 1 }, (_, k) => from + k * dir);
}
/** from から to までが、まだ見つかっていない言葉になっていれば、その言葉の番号（なければ -1） */
export function wordAt(s: WordsearchState, from: number, to: number): number {
  const line = lineOf(from, to);
  if (!line) return -1;
  const text = line.map((i) => s.grid[i]).join("");
  return s.words.findIndex((w, k) => s.owner[k] < 0 && w === text);
}

export const isOver = (s: WordsearchState) => s.owner.every((o) => o >= 0) || s.done.every(Boolean);
export const pointsOf = (s: WordsearchState) =>
  Array.from({ length: s.players }, (_, p) => s.owner.reduce((a, o, i) => a + (o === p ? s.words[i].length : 0), 0));

export const rules = defineRules<WordsearchState, WordsearchAction, Record<string, never>>({
  id: "wordsearch",
  name: "言葉探し",
  category: "words",
  description: "みんなで同じマスから言葉を探す。先に見つけた人のもの",
  howToPlay: [
    `${SIZE}×${SIZE} のマスに、言葉がかくれています（横は左から右、縦は上から下）。下に探す言葉が出ます。`,
    "言葉の最初の文字と、最後の文字をタッチすると見つけたことになります。先に見つけた人のものです。",
    `言葉の文字の数が点。全部見つかるか、${TIME}秒たったら終わり。点の多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const pz = puzzleOf(seed);
    return {
      ...base,
      seed,
      grid: pz.grid,
      words: pz.words.map((w) => w.word),
      cells: pz.words.map((w) => w.cells),
      owner: Array(pz.words.length).fill(-1),
      done: Array(base.players).fill(false),
    };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.done[player]) return { ok: false, reason: "時間切れです" };
    if (a?.type === "stop") return { ok: true, state: { ...s, done: s.done.map((d, i) => d || i === player) } };
    if (a?.type !== "find") return { ok: false, reason: "その操作はできません" };
    const k = wordAt(s, a.from, a.to);
    if (k < 0) return { ok: false, reason: "その言葉は見つかりません" };
    const line = lineOf(a.from, a.to)!;
    return { ok: true, state: { ...s, cells: s.cells.map((c, i) => (i === k ? line : c)), owner: s.owner.map((o, i) => (i === k ? player : o)) } };
  },
  view: (s) => ({ ...hideSeed(s), cells: s.cells.map((c, k) => (s.owner[k] >= 0 ? c : [])) }),
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : s.done.flatMap((d, p) => (d ? [] : [p]))),
  getResult: (s) => (isOver(s) ? rankResult(pointsOf(s), (i) => labelOf(s.names, i), "点", "見つけた言葉の文字の数") : null),
  // CPU（テスト用）：まだの言葉を1つ見つける
  cpuAction: (s, _p, seed) => {
    const free = s.owner.flatMap((o, i) => (o < 0 ? [i] : []));
    const cells = s.cells[free[Math.floor(seededRandom(seed)() * free.length)]];
    return { type: "find", from: cells[0], to: cells[cells.length - 1] };
  },
});

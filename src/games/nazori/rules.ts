import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { hideSeed } from "../../platform/kit/hide";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { DICTS, LANG_NAMES, langOf, type Lang } from "./words";

/**
 * 言葉なぞり：n×n のマス（SIZES から選ぶ）に文字が1つずつ（ひらがな・英語・中国語から選ぶ）。上下左右にとなり合うマスをなぞって言葉を作る（ななめはだめ）。
 * みんな同時。言葉の文字の数が点。なぞったマスは別の文字に変わる。同じ言葉は1回だけ。TIME 秒で終わり
 */
export const SIZES = [5, 6, 7] as const;
export type Size = (typeof SIZES)[number];
export const DEFAULT_SIZE: Size = 6;
const sizeOf = (x: unknown): Size => (SIZES.includes(x as Size) ? (x as Size) : DEFAULT_SIZE);
/** 盤の1辺のマスの数（マスの数から） */
export const sideOf = (grid: readonly unknown[]) => Math.round(Math.sqrt(grid.length));
export const TIME = 90;
/** 盤にいつも、見つけられる言葉がこれだけはあるようにする */
export const MIN_WORDS = 4;
/** 中国語は文字の種類が多く、たまたまできる言葉がほぼないので多めに埋める */
const minWords = (lang: Lang, n: number) => MIN_WORDS + (n - 5) + (lang === "zh" ? 2 : 0);
/** なぞれる一番長い言葉 */
export const MAX_LEN = 6;
const chars = (w: string) => [...w];
/** 埋める文字（言葉に出てくる回数だけ多く出る） */
const LETTERS: Record<Lang, string[]> = {
  ja: chars(DICTS.ja.words.join("")),
  en: chars(DICTS.en.words.join("")),
  zh: chars(DICTS.zh.words.join("")),
};
export interface NazoriOptions {
  lang: Lang;
  /** 盤の1辺のマスの数 */
  size: Size;
}

export interface Found {
  word: string;
  seat: number;
}
export interface NazoriState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 文字の種類 */
  lang: Lang;
  /** マスの文字（みんな同じ） */
  grid: string[];
  /** 見つけた言葉（古い順） */
  found: Found[];
  /** 最後に文字が変わったマス */
  changed: number[];
  /** 時間切れを送った席 */
  done: boolean[];
}
/** trace：なぞったマス（順に） */
export type NazoriAction = { type: "trace"; cells: number[] } | { type: "stop" };

/** 上下左右にとなり合う（ななめはだめ） */
export const isNext = (a: number, b: number, n: number) =>
  Math.abs(Math.floor(a / n) - Math.floor(b / n)) + Math.abs((a % n) - (b % n)) === 1;
const neighbors = (i: number, n: number) => [i - n, i + n, i % n ? i - 1 : -1, (i + 1) % n ? i + 1 : -1].filter((j) => j >= 0 && j < n * n);

/** なぞり方として正しいか（マスの中・同じマスは1回・となり合う） */
export function validPath(cells: unknown, min: number, n: number): cells is number[] {
  if (!Array.isArray(cells) || cells.length < min || cells.length > MAX_LEN) return false;
  if (!cells.every((c) => Number.isInteger(c) && c >= 0 && c < n * n)) return false;
  if (new Set(cells).size !== cells.length) return false;
  return cells.every((c, k) => k === 0 || isNext(cells[k - 1], c, n));
}
const SETS: Record<Lang, Set<string>> = { ja: new Set(DICTS.ja.words), en: new Set(DICTS.en.words), zh: new Set(DICTS.zh.words) };
export const isWord = (lang: Lang, w: string) => SETS[lang].has(w);
/** 日本語訳（日本語の言葉は空） */
export const meaningOf = (lang: Lang, w: string) => DICTS[lang].meaning.get(w) ?? "";
export const wordOf = (grid: readonly string[], cells: readonly number[]) => cells.map((c) => grid[c]).join("");

/** 盤の上で word をなぞれる道（なければ null） */
export function pathOf(grid: readonly string[], text: string): number[] | null {
  const word = chars(text);
  const n = sideOf(grid);
  const go = (path: number[]): number[] | null => {
    if (path.length === word.length) return path;
    for (const j of neighbors(path[path.length - 1], n)) {
      if (grid[j] === word[path.length] && !path.includes(j)) {
        const r = go([...path, j]);
        if (r) return r;
      }
    }
    return null;
  };
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== word[0]) continue;
    const r = go([i]);
    if (r) return r;
  }
  return null;
}
/** 盤で見つけられる、まだ見つかっていない言葉 */
export const findable = (lang: Lang, grid: readonly string[], found: readonly Found[]) =>
  DICTS[lang].words.filter((w) => !found.some((f) => f.word === w) && pathOf(grid, w));

/** start から始まる、長さ len の道（ランダム。作れなければ null） */
function randomPath(n: number, start: number, len: number, rand: () => number, ok: (i: number) => boolean): number[] | null {
  const go = (path: number[]): number[] | null => {
    if (path.length === len) return path;
    for (const j of shuffled(neighbors(path[path.length - 1], n), rand)) {
      if (path.includes(j) || !ok(j)) continue;
      const r = go([...path, j]);
      if (r) return r;
    }
    return null;
  };
  return go([start]);
}
const letter = (lang: Lang, rand: () => number, not = "") => {
  const list = LETTERS[lang];
  for (;;) {
    const c = list[Math.floor(rand() * list.length)];
    if (c !== not) return c;
  }
};
/** 見つけられる言葉が MIN_WORDS より少なければ、言葉を埋める（starts のどれかから始まる道に） */
function topUp(lang: Lang, grid: string[], found: readonly Found[], rand: () => number, starts: readonly number[], keep: (i: number, c: string) => boolean) {
  const words = shuffled(DICTS[lang].words.filter((w) => chars(w).length >= 3 && chars(w).length <= 4), rand);
  const short = shuffled(DICTS[lang].words.filter((w) => chars(w).length < 3), rand);
  for (let tries = 0; tries < 40 && findable(lang, grid, found).length < minWords(lang, sideOf(grid)); tries++) {
    // 中国語は2文字の言葉が多いので、半分は短い言葉も埋める
    const w = chars(lang === "zh" && tries % 2 ? short[tries % short.length] : words[tries % words.length]);
    if (found.some((f) => f.word === w.join(""))) continue;
    const start = starts[Math.floor(rand() * starts.length)];
    const path = randomPath(sideOf(grid), start, w.length, rand, () => true);
    if (!path || !path.every((c, k) => keep(c, w[k]))) continue;
    path.forEach((c, k) => (grid[c] = w[k]));
  }
}

export function boardOf(lang: Lang, n: number, seed: number): string[] {
  const rand = seededRandom(seed);
  const grid: string[] = Array(n * n).fill("");
  const all = Array.from({ length: n * n }, (_, i) => i);
  // はじめに言葉をいくつか、重ならないように埋める
  let placed = 0;
  for (const text of shuffled(DICTS[lang].words.filter((x) => chars(x).length >= 3 && chars(x).length <= 5), rand)) {
    if (placed >= minWords(lang, n) - 1) break;
    const w = chars(text);
    const free = all.filter((i) => !grid[i]);
    const start = free[Math.floor(rand() * free.length)];
    const path = randomPath(n, start, w.length, rand, (i) => !grid[i]);
    if (!path) continue;
    path.forEach((c, k) => (grid[c] = w[k]));
    placed++;
  }
  for (const i of all) if (!grid[i]) grid[i] = letter(lang, rand);
  topUp(lang, grid, [], rand, all, () => true);
  return grid;
}

/** cells を別の文字に入れかえた盤 */
export function refill(lang: Lang, grid: readonly string[], cells: readonly number[], found: readonly Found[], seed: number): string[] {
  const rand = seededRandom(seed);
  const next = [...grid];
  for (const c of cells) next[c] = letter(lang, rand, grid[c]);
  // 入れかえたマスは、前と同じ文字にしない
  topUp(lang, next, found, rand, cells, (i, ch) => !cells.includes(i) || ch !== grid[i]);
  return next;
}

export const isOver = (s: NazoriState) => s.done.every(Boolean);
export const pointsOf = (s: NazoriState) =>
  Array.from({ length: s.players }, (_, p) => s.found.reduce((a, f) => a + (f.seat === p ? f.word.length : 0), 0));

export const rules = defineRules<NazoriState, NazoriAction, NazoriOptions>({
  id: "nazori",
  name: "言葉なぞり",
  category: "words",
  description: "文字のマスをなぞって言葉を作る。長い言葉ほど高い点。英語・中国語もあります",
  howToPlay: [
    `${SIZES.map((n) => `${n}×${n}`).join("・")} のマス（選べます）に、文字が1つずつ並んでいます。みんな同じマスを同時に使います。`,
    `文字は${Object.values(LANG_NAMES).join("・")}（漢字）から選べます。英語と中国語は、見つけた言葉の日本語訳が出ます。`,
    "上下左右のとなりのマスへ指でなぞって、言葉を作ります（ななめはだめ）。同じマスは1回だけ。",
    "言葉の文字の数が点。なぞったマスは別の文字に変わります。同じ言葉は1回だけ（見つけた言葉は下に残ります）。",
    `${TIME}秒たったら終わり。点の多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: { lang: "ja", size: DEFAULT_SIZE },
  createInitialState: (o, seed, players, names) => {
    const base = partyBase(players, names);
    const lang = langOf(o?.lang);
    return { ...base, seed, lang, grid: boardOf(lang, sizeOf(o?.size), seed), found: [], changed: [], done: Array(base.players).fill(false) };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.done[player]) return { ok: false, reason: "時間切れです" };
    if (a?.type === "stop") return { ok: true, state: { ...s, done: s.done.map((d, i) => d || i === player) } };
    if (a?.type !== "trace" || !validPath(a.cells, DICTS[s.lang].min, sideOf(s.grid))) return { ok: false, reason: "その操作はできません" };
    const word = wordOf(s.grid, a.cells);
    if (!isWord(s.lang, word)) return { ok: false, reason: "その言葉はありません" };
    if (s.found.some((f) => f.word === word)) return { ok: false, reason: "その言葉はもう見つかっています" };
    const found = [...s.found, { word, seat: player }];
    const grid = refill(s.lang, s.grid, a.cells, found, mixSeed(s.seed, found.length));
    return { ok: true, state: { ...s, grid, found, changed: [...a.cells] } };
  },
  view: (s) => hideSeed(s),
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : s.done.flatMap((d, p) => (d ? [] : [p]))),
  getResult: (s) => (isOver(s) ? rankResult(pointsOf(s), (i) => labelOf(s.names, i), "点", "見つけた言葉の文字の数") : null),
  // CPU（テスト用）：見つけられる言葉を1つなぞる。言葉が8つ見つかったら終わりにする
  cpuAction: (s, _p, seed) => {
    const words = s.found.length >= 8 ? [] : findable(s.lang, s.grid, s.found);
    if (!words.length) return { type: "stop" };
    const w = words[Math.floor(seededRandom(seed)() * words.length)];
    return { type: "trace", cells: pathOf(s.grid, w)! };
  },
});

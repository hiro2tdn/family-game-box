import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { hideSeed } from "../../platform/kit/hide";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { DICTS, LANG_NAMES, langOf, type Lang } from "./words";

/**
 * 言葉なぞり：n×n のマス（SIZES から選ぶ）に文字が1つずつ（ひらがな・英語・中国語から選ぶ）。上下左右にとなり合うマスをなぞって言葉を作る（ななめはだめ）。
 * みんな同時。言葉の文字の数が点。リストにない言葉をなぞるとお手付きで−1点。なぞったマスは別の文字に変わる。同じ言葉は1回だけ。取れる言葉がなくなると新しい盤。TIME 秒で終わり
 */
export const SIZES = [6, 8, 10] as const;
export type Size = (typeof SIZES)[number];
export const DEFAULT_SIZE: Size = 8;
const sizeOf = (x: unknown): Size => (SIZES.includes(x as Size) ? (x as Size) : DEFAULT_SIZE);
/** 盤の1辺のマスの数（マスの数から） */
export const sideOf = (grid: readonly unknown[]) => Math.round(Math.sqrt(grid.length));
export const TIME = 60;
/** 新しい盤には、見つけられる言葉がこれだけはあるようにする */
export const MIN_WORDS = 4;
/** 中国語は文字の種類が多く、たまたまできる言葉がほぼないので多めに埋める */
const minWords = (lang: Lang, n: number) => MIN_WORDS + Math.round((n * n) / 16) + (lang === "zh" ? 2 : 0);
/** なぞれる一番長い言葉 */
export const MAX_LEN = 8;
/** 言葉を埋めるときに試す回数 */
const TOP_UP_TRIES = 80;
const chars = (w: string) => [...w];
/** 埋める文字（言葉に出てくる回数だけ多く出る） */
const LETTERS: Record<Lang, string[]> = {
  // 小さい「ゃゅょっ」と「ー」は、言葉に出てくる回数の3分の1だけ（多いと読みにくい）
  ja: chars(DICTS.ja.words.join("")).filter((c, i) => !/[ぁぃぅぇぉゃゅょっー]/.test(c) || i % 3 === 0),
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
  /** 見つけたときの beat */
  beat: number;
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
  /** 席ごとのお手付きの数（リストにない言葉をなぞった回数。1回−1点） */
  misses: number[];
  /** 最後に文字が変わったマス */
  changed: number[];
  /** 新しい盤にした回数（取れる言葉がなくなると新しい盤になる） */
  boards: number;
  /** 時間切れを送った席 */
  done: boolean[];
  /** 始まってからの秒（人のスマホが1秒ごとに tick で送る） */
  tick: number;
  /** CPU が考える区切りの番号（秒が進むか、残っている席がみんな待つと1つ進む） */
  beat: number;
  /** 席ごとの、待っている beat（待っていなければ -1。CPU だけが待つ） */
  waiting: number[];
}
/**
 * trace：なぞったマス（順に）。tick：始まってからの秒（人のスマホが送る）。
 * wait：次の tick まで待つ（CPU だけが使う。待っている席は、次の tick まで操作する人に入らない）
 */
export type NazoriAction = { type: "trace"; cells: number[] } | { type: "tick"; t: number } | { type: "wait" } | { type: "stop" };

/** CPU が1秒ごとに言葉を取る見こみ（強さごと。弱い：約8秒に1つ・普通：約5秒に1つ・強い：約3〜4秒に1つ） */
export const CPU_RATE = [0.12, 0.2, 0.28] as const;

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
export function findable(lang: Lang, grid: readonly string[], found: readonly Found[]): string[] {
  // 盤にない文字をふくむ言葉は、道を探す前に外す（言葉がたくさんあっても速いように）
  const has = new Set(grid);
  const taken = new Set(found.map((f) => f.word));
  return DICTS[lang].words.filter((w) => !taken.has(w) && chars(w).every((c) => has.has(c)) && pathOf(grid, w));
}

/** start から始まる、長さ len の道（ランダム。作れなければ null） */
function randomPath(n: number, start: number, len: number, rand: () => number, ok: (i: number) => boolean): number[] | null {
  if (!ok(start)) return null;
  let budget = 400; // 道を探す手数の上限（長い道でも時間がかかりすぎないように）
  const go = (path: number[]): number[] | null => {
    if (path.length === len) return path;
    if (--budget < 0) return null;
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
function topUp(lang: Lang, grid: string[], found: readonly Found[], rand: () => number, starts: readonly number[]) {
  const n = sideOf(grid);
  const all = Array.from({ length: n * n }, (_, i) => i);
  const words = shuffled(DICTS[lang].words.filter((w) => chars(w).length >= 3 && chars(w).length <= 4), rand);
  const short = shuffled(DICTS[lang].words.filter((w) => chars(w).length < 3), rand);
  for (let tries = 0; tries < TOP_UP_TRIES; tries++) {
    const now = findable(lang, grid, found);
    if (now.length >= minWords(lang, n)) return;
    // 今見つけられる言葉のマスは書きかえない（埋めるたびに言葉が減らないように）
    const keepCells = new Set(now.flatMap((w) => pathOf(grid, w) ?? []));
    // 中国語は2文字の言葉が多いので、半分は短い言葉も埋める
    const w = chars(lang === "zh" && tries % 2 ? short[tries % short.length] : words[tries % words.length]);
    if (found.some((f) => f.word === w.join("")) || now.includes(w.join(""))) continue;
    // はじめは入れかえたマスから。うまくいかなければ、どこからでも
    const from = (tries < TOP_UP_TRIES / 2 ? starts : all).filter((i) => !keepCells.has(i));
    if (!from.length) continue;
    const start = from[Math.floor(rand() * from.length)];
    const path = randomPath(n, start, w.length, rand, (i) => !keepCells.has(i));
    if (!path) continue;
    path.forEach((c, k) => (grid[c] = w[k]));
  }
}

/** 盤の大きさごとの、長い言葉（5文字以上）を1つの長さに置く数 */
export const longPerLength = (n: number) => Math.max(1, Math.round((n * n) / 32));

/**
 * 新しい盤（found の言葉は使わない）。辞書の言葉を、長いものから重ならないように置いて組み立てる：
 * 1. 長い言葉：一番長い長さから5文字まで（盤の1辺より長いものは使わない）、長さごとに longPerLength 個ずつ
 * 2. 残りのすき間：空いているまわりが少ないマス（すみ・行き止まり）から順に、4・3・2文字の言葉で埋める
 * 3. どうしても言葉が入らないマスだけ、文字で埋める
 */
export function boardOf(lang: Lang, n: number, seed: number, found: readonly Found[] = []): string[] {
  const rand = seededRandom(seed);
  const grid: string[] = Array(n * n).fill("");
  const used = new Set(found.map((f) => f.word));
  const byLen = new Map<number, string[]>();
  for (const w of shuffled(DICTS[lang].words, rand)) {
    const len = chars(w).length;
    byLen.set(len, [...(byLen.get(len) ?? []), w]);
  }
  const empty = (i: number) => !grid[i];
  // start から len マスの空いた道に、len 文字のまだ使っていない言葉を置く（試す言葉は数個まで）
  const place = (start: number, len: number, tries: number) => {
    const list = byLen.get(len) ?? [];
    for (let t = 0; t < tries && list.length; t++) {
      const w = list[Math.floor(rand() * list.length)];
      if (used.has(w)) continue;
      const path = randomPath(n, start, len, rand, empty);
      if (!path) return false;
      chars(w).forEach((c, k) => (grid[path[k]] = c));
      used.add(w);
      return true;
    }
    return false;
  };
  const max = DICTS[lang].max;
  for (let len = Math.min(max, n); len >= Math.min(5, max); len--) {
    for (let k = 0; k < longPerLength(n); k++) {
      for (let t = 0; t < 20; t++) {
        const free = grid.flatMap((c, i) => (c ? [] : [i]));
        if (place(free[Math.floor(rand() * free.length)], len, 3)) break;
      }
    }
  }
  for (;;) {
    const free = grid.flatMap((c, i) => (c ? [] : [i]));
    if (!free.length) break;
    // 空いたとなりが一番少ないマスから（すき間を残さないように）
    const room = (i: number) => neighbors(i, n).filter(empty).length;
    const least = Math.min(...free.map(room));
    const pick = free.filter((i) => room(i) === least);
    const start = pick[Math.floor(rand() * pick.length)];
    if (![4, 3, 2].some((len) => len >= DICTS[lang].min && place(start, len, 6))) grid[start] = letter(lang, rand);
  }
  topUp(lang, grid, found, rand, grid.map((_c, i) => i));
  return grid;
}

/** cells を別の文字に入れかえた盤（前と同じ文字にはしない。言葉は埋めない） */
export function refill(lang: Lang, grid: readonly string[], cells: readonly number[], seed: number): string[] {
  const rand = seededRandom(seed);
  const next = [...grid];
  for (const c of cells) next[c] = letter(lang, rand, grid[c]);
  return next;
}

/** まだ終わっていない席がみんな待っていたら（CPU だけのとき）、次の区切りに進む */
const unblock = (s: NazoriState): NazoriState => (s.waiting.every((w, i) => s.done[i] || w === s.beat) ? { ...s, beat: s.beat + 1 } : s);

export const isOver = (s: NazoriState) => s.done.every(Boolean);
/** お手付き1回で引く点 */
export const MISS = 1;
export const pointsOf = (s: NazoriState) =>
  Array.from({ length: s.players }, (_, p) => s.found.reduce((a, f) => a + (f.seat === p ? f.word.length : 0), 0) - (s.misses?.[p] ?? 0) * MISS);

export const rules = defineRules<NazoriState, NazoriAction, NazoriOptions>({
  id: "nazori",
  name: "言葉なぞり",
  category: "deduce",
  description: "文字のマスをなぞって言葉を作る。長い言葉ほど高い点。英語・中国語もあります",
  howToPlay: [
    `${SIZES.map((n) => `${n}×${n}`).join("・")} のマス（選べます）に、文字が1つずつ並んでいます。みんな同じマスを同時に使います。`,
    `文字は${Object.values(LANG_NAMES).join("・")}（漢字）から選べます。英語と中国語は、見つけた言葉の日本語訳が出ます。`,
    "上下左右のとなりのマスへ指でなぞって、言葉を作ります（ななめはだめ）。同じマスは1回だけ。",
    "言葉の文字の数が点。なぞったマスは別の文字に変わります。同じ言葉は1回だけ（見つけた言葉は下に残ります）。",
    "リストにない言葉をなぞるとお手付きで−1点（もう見つかっている言葉は0点で、引かれません）。",
    "盤の上に、今の盤で取れる言葉の残りの数と文字数が出ます。0個になったら新しい盤になります。",
    `${TIME}秒たったら終わり。点の多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: { lang: "ja", size: DEFAULT_SIZE },
  createInitialState: (o, seed, players, names) => {
    const base = partyBase(players, names);
    const lang = langOf(o?.lang);
    return { ...base, seed, lang, grid: boardOf(lang, sizeOf(o?.size), seed), found: [], misses: Array(base.players).fill(0), changed: [], boards: 0, done: Array(base.players).fill(false), tick: 0, beat: 0, waiting: Array(base.players).fill(-1) };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.done[player]) return { ok: false, reason: "時間切れです" };
    if (s.waiting[player] === s.beat) return { ok: false, reason: "次の秒まで待っています" };
    if (a?.type === "stop") return { ok: true, state: unblock({ ...s, done: s.done.map((d, i) => d || i === player) }) };
    if (a?.type === "tick") {
      if (!Number.isInteger(a.t) || a.t < 0 || a.t > TIME) return { ok: false, reason: "その操作はできません" };
      return { ok: true, state: a.t > s.tick ? { ...s, tick: a.t, beat: s.beat + 1 } : s };
    }
    if (a?.type === "wait") {
      return { ok: true, state: unblock({ ...s, waiting: s.waiting.map((w, i) => (i === player ? s.beat : w)) }) };
    }
    if (a?.type !== "trace" || !validPath(a.cells, DICTS[s.lang].min, sideOf(s.grid))) return { ok: false, reason: "その操作はできません" };
    const word = wordOf(s.grid, a.cells);
    // リストにない言葉はお手付き（盤はそのまま）。もう見つかっている言葉は、取り合いで負けただけかもしれないので引かない
    if (!isWord(s.lang, word)) return { ok: true, state: { ...s, misses: Array.from({ length: s.players }, (_, i) => (s.misses?.[i] ?? 0) + (i === player ? 1 : 0)) } };
    if (s.found.some((f) => f.word === word)) return { ok: false, reason: "その言葉はもう見つかっています" };
    const found = [...s.found, { word, seat: player, beat: s.beat }];
    const grid = refill(s.lang, s.grid, a.cells, mixSeed(s.seed, found.length));
    if (findable(s.lang, grid, found).length > 0) return { ok: true, state: { ...s, grid, found, changed: [...a.cells] } };
    // 取れる言葉がなくなったら、新しい盤にする
    const n = sideOf(grid);
    const fresh = boardOf(s.lang, n, mixSeed(s.seed, 1000 + found.length), found);
    return { ok: true, state: { ...s, grid: fresh, found, changed: fresh.map((_c, i) => i), boards: s.boards + 1 } };
  },
  view: (s) => hideSeed(s),
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : s.done.flatMap((d, p) => (d || s.waiting[p] === s.beat ? [] : [p]))),
  getResult: (s) => (isOver(s) ? rankResult(pointsOf(s), (i) => labelOf(s.names, i), "点", "見つけた言葉の文字の数") : null),
  // CPU：1秒（tick）に1回だけ、強さに合った見こみで言葉を1つなぞる（弱いと短い言葉・強いと長い言葉）。取らないときは次の秒まで待つ。
  // 時間切れか、ほかの人がみんな終わったら終わり。CPU だけのとき（テスト）は秒が進まないので、言葉が8つ見つかったら終わり
  cpuAction: (s, p, seed, level) => {
    const others = s.done.every((d, i) => d || i === p);
    if (s.tick >= TIME || (others && s.players > 1) || (s.tick === 0 && s.found.length >= 8)) return { type: "stop" };
    const rand = seededRandom(seed);
    const lv = level === 0 || level === 2 ? level : 1;
    // 1つの区切りに取るのは1つまで
    if (s.found.some((f) => f.seat === p && f.beat === s.beat) || rand() >= CPU_RATE[lv]) return { type: "wait" };
    const words = findable(s.lang, s.grid, s.found).sort((a, b) => chars(a).length - chars(b).length);
    if (!words.length) return { type: "wait" };
    const third = Math.max(1, Math.ceil(words.length / 3));
    const pool = lv === 0 ? words.slice(0, third) : lv === 2 ? words.slice(-third) : words;
    const w = pool[Math.floor(rand() * pool.length)];
    return { type: "trace", cells: pathOf(s.grid, w)! };
  },
});

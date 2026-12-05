import { pick } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { KANA, wordsOfLength, type Word } from "../../platform/kit/words";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * ことばあて：かくれたことば（ヒントはなかま）の文字を、順番に1つずつえらんであける。
 * あいた文字の数だけ点。さいごの文字をあけた人はボーナス。3つのことばで点を競う
 */
export const WORDS = 3;
export const POOL = 12;
export const BONUS = 2;

export interface HangmanState extends PartyBase {
  words: Word[];
  /** ことばごとの、えらべる文字（ことばの文字＋まぜた文字） */
  pools: string[][];
  index: number;
  opened: string[];
  turn: number;
  scores: number[];
  last: { seat: number; letter: string; hits: number } | null;
}
export type HangmanAction = { type: "letter"; letter: string };

export const word = (s: HangmanState) => s.words[s.index]?.word ?? "";
export const solved = (s: HangmanState) => [...word(s)].every((c) => s.opened.includes(c));
export const isOver = (s: HangmanState) => s.index >= WORDS;
export const lettersLeft = (s: HangmanState) => (isOver(s) ? [] : s.pools[s.index].filter((c) => !s.opened.includes(c)));

export const rules = defineRules<HangmanState, HangmanAction, Record<string, never>>({
  id: "hangman",
  name: "ことばあて",
  category: "words",
  description: "かくれたことばの文字を、順番に1つずつえらんであける。あけた文字の数が点。さいごの文字をあけるとボーナス（2〜4人。足りない席は CPU）",
  howToPlay: [
    `かくれたことばがあります（ヒントになかまが出ます）。自分の番には、下の${POOL}文字から1つえらびます。`,
    "その文字がことばに入っていたら、あいた数だけ点。入っていなかったら0点。",
    `ことばがぜんぶあいたら、さいごにあけた人に${BONUS}点のボーナス。次のことばへ。${WORDS}つのことばで点の多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const rand = seededRandom(seed);
    const words = shuffled(wordsOfLength(4, 5), rand).slice(0, WORDS);
    const pools = words.map((w) => {
      const own = [...new Set(w.word)];
      const others = shuffled([...KANA].filter((c) => !own.includes(c)), rand).slice(0, POOL - own.length);
      return shuffled([...own, ...others], rand);
    });
    return { ...base, words, pools, index: 0, opened: [], turn: 0, scores: Array(base.players).fill(0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "letter" || !lettersLeft(s).includes(a.letter)) return { ok: false, reason: "その文字はえらべません" };
    const hits = [...word(s)].filter((c) => c === a.letter).length;
    const opened = [...s.opened, a.letter];
    const done = [...word(s)].every((c) => opened.includes(c));
    const scores = s.scores.map((x, i) => (i === player ? x + hits + (done ? BONUS : 0) : x));
    return {
      ok: true,
      state: { ...s, scores, opened: done ? [] : opened, index: done ? s.index + 1 : s.index, turn: nextSeat(s, player), last: { seat: player, letter: a.letter, hits } },
    };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "あけた文字の数") : null),
  // CPU：ことばのなかから、あたるかもしれない文字をえらぶ（半分くらいは当てる）
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    const left = lettersLeft(s);
    const good = left.filter((c) => word(s).includes(c));
    return { type: "letter", letter: good.length && rand() < 0.5 ? pick(good, rand) : pick(left, rand) };
  },
});

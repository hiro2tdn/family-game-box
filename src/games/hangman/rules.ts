import { pick } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { KANA, wordsOfLength, type Word } from "../../platform/kit/words";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { hideAll } from "../../platform/kit/hide";

/** 隠した文字（まだ開いていない文字の代わり） */
export const UNKNOWN = "？";

/**
 * 言葉当て：かくれた言葉（ヒントは仲間）の文字を、順番に1つずつ選んで開ける。
 * 空いた文字の数だけ点。最後の文字を開けた人はボーナス。3つの言葉で点を競う
 */
export const WORDS = 3;
export const POOL = 12;
export const BONUS = 2;

export interface HangmanState extends PartyBase {
  words: Word[];
  /** 言葉ごとの、選べる文字（言葉の文字＋まぜた文字） */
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
  name: "言葉当て",
  category: "words",
  description: "かくれた言葉の文字を、順番に1つずつ選んで開ける。開けた文字の数が点。最後の文字を開けるとボーナス",
  howToPlay: [
    `かくれた言葉があります（ヒントに仲間が出ます）。自分の番には、下の${POOL}文字から1つ選びます。`,
    "その文字が言葉に入っていたら、空いた数だけ点。入っていなかったら0点。",
    `言葉が全部あいたら、最後に開けた人に${BONUS}点のボーナス。次の言葉へ。${WORDS}つの言葉で点の多い人の勝ち。`,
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
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "letter" || !lettersLeft(s).includes(a.letter)) return { ok: false, reason: "その文字は選べません" };
    const hits = [...word(s)].filter((c) => c === a.letter).length;
    const opened = [...s.opened, a.letter];
    const done = [...word(s)].every((c) => opened.includes(c));
    const scores = s.scores.map((x, i) => (i === player ? x + hits + (done ? BONUS : 0) : x));
    return {
      ok: true,
      state: { ...s, scores, opened: done ? [] : opened, index: done ? s.index + 1 : s.index, turn: nextSeat(s, player), last: { seat: player, letter: a.letter, hits } },
    };
  }),
  // 今の言葉はまだ開いていない文字を、この先の言葉と文字は全部隠す（文字の数とヒントの仲間はわかる）
  view: (s) => ({
    ...s,
    words: s.words.map((w, i) => (i < s.index ? w : { ...w, word: [...w.word].map((c) => (i === s.index && s.opened.includes(c) ? c : UNKNOWN)).join("") })),
    pools: s.pools.map((p, i) => (i > s.index ? hideAll(p, UNKNOWN) : p)),
  }),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "開けた文字の数") : null),
  // CPU：言葉のなかから、当たるかもしれない文字を選ぶ（半分くらいは当てる）
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    const left = lettersLeft(s);
    const good = left.filter((c) => word(s).includes(c));
    return { type: "letter", letter: good.length && rand() < 0.5 ? pick(good, rand) : pick(left, rand) };
  },
});

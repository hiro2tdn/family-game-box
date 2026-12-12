import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { SHIRITORI_WORDS } from "../../platform/kit/words";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * しりとりバトル：自分の番に、今のことばの最後の字で始まることばの候補（4つまで）から1つ選ぶ。
 * 次の人の始まる字のことばがもう残っていなければ、つながらなくさせたボーナス（次の人は新しいことばから）。
 * 一度出たことばは使えない
 */
/** 1人が答える回数 */
export const TURNS_EACH = 8;
/** 出せる候補の数 */
export const OFFERS = 4;
/** 次の人をつながらなくしたボーナス */
export const TRAP_BONUS = 3;

/** 「ん」で終わることばは使わない */
export const POOL = SHIRITORI_WORDS.filter((w) => !w.endsWith("ん"));

const DAKU: Record<string, string> = {};
"がぎぐげござじずぜぞだぢづでどばびぶべぼ".split("").forEach((c, i) => (DAKU[c] = "かきくけこさしすせそたちつてとはひふへほ"[i]));
"ぱぴぷぺぽ".split("").forEach((c, i) => (DAKU[c] = "はひふへほ"[i]));
/** 濁点・半濁点をとった字（「ば」も「は」も「ぱ」も同じに見る） */
export const plain = (ch: string) => DAKU[ch] ?? ch;
export const headOf = (w: string) => plain(w[0]);
export const tailOf = (w: string) => plain(w[w.length - 1]);

export interface ShiritoriState extends PartyBase {
  seed: number;
  /** 出たことば（POOL の番号） */
  used: number[];
  /** 今のことば */
  word: string;
  turn: number;
  /** 答えた回数（つながらなかった番も数える） */
  turns: number;
  scores: number[];
  /** 前の番（trap：次の人の候補をなくした） */
  last: { seat: number; word: string; trap: boolean } | null;
}
export type ShiritoriAction = { type: "say"; word: string };

/** その字で始まる、まだ出ていないことば */
export const leftFor = (s: { used: number[] }, ch: string) => POOL.filter((w, i) => headOf(w) === ch && !s.used.includes(i));
/** 今の番の人の候補（シードで決まる、4つまで） */
export function offersOf(s: ShiritoriState): string[] {
  const left = leftFor(s, tailOf(s.word));
  // めったにないが、つながることばがないときは、残っていることばのどれでも
  const list = left.length ? left : POOL.filter((_, i) => !s.used.includes(i));
  return shuffled(list, seededRandom(mixSeed(s.seed, s.turns))).slice(0, OFFERS);
}
export const isOver = (s: ShiritoriState) => s.turns >= TURNS_EACH * s.players;

/** 新しく始めることば（つながる先があるもの） */
function freshWord(seed: number, n: number, used: number[]): string {
  const left = POOL.filter((_, i) => !used.includes(i));
  const list = shuffled(left, seededRandom(mixSeed(seed, 1000 + n)));
  return list.find((w) => leftFor({ used }, tailOf(w)).some((x) => x !== w)) ?? list[0];
}

export const rules = defineRules<ShiritoriState, ShiritoriAction, Record<string, never>>({
  id: "shiritori",
  name: "しりとりバトル",
  category: "words",
  description: "候補のことばから選んでしりとり。次の人がつなげられない字で終わらせるとボーナス",
  howToPlay: [
    "自分の番に、今のことばの最後の字で始まることばの候補が4つまで出ます。1つ選ぶと、文字の数だけ点が入ります。",
    "「が」と「か」、「ば」「ぱ」と「は」のように、点々や丸は気にしません。一度出たことばは、もう出ません。",
    `選んだことばの最後の字で始まることばがもう残っていなければ、次の人はつながりません。選んだ人に +${TRAP_BONUS}点。次の人は新しいことばから続けます。`,
    "候補の下の数は、次の人の候補がいくつ残るか。0 のことばがねらい目です。",
    `1人${TURNS_EACH}回ずつで終わり。点の一番多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const word = freshWord(seed, 0, []);
    return { ...base, seed, used: [POOL.indexOf(word)], word, turn: 0, turns: 0, scores: Array(base.players).fill(0), last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "say" || typeof a.word !== "string" || !offersOf(s).includes(a.word)) return { ok: false, reason: "候補から選んでね" };
    let used = [...s.used, POOL.indexOf(a.word)];
    // 次の人の候補がなければ、つながらなくしたボーナス。次の人は新しいことばから
    const trap = leftFor({ used }, tailOf(a.word)).length === 0;
    let word = a.word;
    if (trap) {
      word = freshWord(s.seed, s.turns + 1, used);
      used = [...used, POOL.indexOf(word)];
    }
    return {
      ok: true,
      state: {
        ...s,
        word,
        used,
        turn: nextSeat(s, player),
        turns: s.turns + 1,
        scores: s.scores.map((x, p) => (p === player ? x + a.word.length + (trap ? TRAP_BONUS : 0) : x)),
        last: { seat: player, word: a.word, trap },
      },
    };
  }),
  getResult: (s) => (isOver(s) ? rankResult(s.scores, (i) => labelOf(s.names, i), "点", "みんな答えました") : null),
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    const offers = offersOf(s);
    const used = (w: string) => [...s.used, POOL.indexOf(w)];
    // 次の人がつながらないことばを好む。長いことばも少し好む
    return {
      type: "say",
      word: pickBest(offers, (w) => w.length + (leftFor({ used: used(w) }, tailOf(w)).length === 0 ? TRAP_BONUS : 0) + rand() * 1.5, rand),
    };
  },
});

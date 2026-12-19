import { pickBest } from "../../platform/kit/cpu";
import { idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { hideSeed } from "../../platform/kit/hide";
import { dieRoll, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules, type GameResult } from "../../platform/types";

/**
 * サイコロ陣取り：6×6 の盤。サイコロ2個の目が「たて・よこ」の場所になる。
 * あいたマスは自分のものに、ほかの人のマスはうばえる、自分のマスは固めて取られなくできる。
 * 自分のマスを縦・横・ななめに4つ並べた人の勝ち
 */
export const G = { cols: 6, rows: 6 };
export const LINE = 4;
export const MAX_ROUNDS = 15;

export interface DiceGridState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** マスの持ち主（-1 は空き） */
  owner: number[];
  /** 固めたマス（取られない） */
  locked: boolean[];
  turn: number;
  rolls: number;
  /** 今の番の人のサイコロ2個（rollOf(seed, rolls)） */
  dice: [number, number];
  rounds: number;
  /** 4つ並んだ人（周の終わりに決まる） */
  winners: number[];
  over: boolean;
  last: { seat: number; dice: [number, number]; at: number; kind: "take" | "steal" | "lock" | "pass"; from: number } | null;
}
export type DiceGridAction = { type: "take"; at: number } | { type: "pass" };

/** 今の番の人のサイコロ2個 */
export const diceOf = (s: DiceGridState): [number, number] => s.dice;
/** rolls 回目にふるサイコロ2個 */
const rollOf = (seed: number, rolls: number): [number, number] => [dieRoll(seed, rolls * 2), dieRoll(seed, rolls * 2 + 1)];

/** 取れるマスの候補（ぞろ目なら、その目の行と列のどこでも） */
export function spotsOf(s: DiceGridState): number[] {
  const [a, b] = diceOf(s);
  const spots =
    a === b
      ? Array.from({ length: 6 }, (_, k) => [idxOf(G, a - 1, k), idxOf(G, k, a - 1)]).flat()
      : [idxOf(G, a - 1, b - 1), idxOf(G, b - 1, a - 1)];
  return [...new Set(spots)].filter((i) => !s.locked[i]);
}

const LINES: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];
/** その席の、縦・横・ななめに一番長く並んだ数 */
export function longest(owner: readonly number[], seat: number): number {
  let best = 0;
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== seat) continue;
    const { r, c } = rcOf(G, i);
    for (const [dr, dc] of LINES) {
      let k = 1;
      while (inGrid(G, r + dr * k, c + dc * k) && owner[idxOf(G, r + dr * k, c + dc * k)] === seat) k++;
      best = Math.max(best, k);
    }
  }
  return best;
}
export const cellsOf = (s: { owner: number[] }, seat: number) => s.owner.filter((o) => o === seat).length;
export const isOver = (s: DiceGridState) => s.over;

export const rules = defineRules<DiceGridState, DiceGridAction, Record<string, never>>({
  id: "dicegrid",
  name: "サイコロ陣取り",
  category: "dice",
  description: "サイコロ2個の目が、取れるマスの場所。ほかの人のマスもうばえる。自分のマスを4つ並べた人の勝ち",
  howToPlay: [
    "盤は 6×6。自分の番にサイコロが2個ふられます。目の組（たて・よこ）のマスが取れます。例：2と5なら「たて2・よこ5」か「たて5・よこ2」。",
    "ぞろ目なら、その目の列か行のどのマスでも選べます。",
    "あいたマスは自分のものに。ほかの人のマスならうばえます。自分のマスを選ぶと固まって、もう取られません（固まったマスは選べません）。",
    "自分のマスを縦・横・ななめに4つ並べたら勝ち。最後の席まで回ったところで決めます（何人か並べたら、その人たちみんなの勝ち）。",
    `${MAX_ROUNDS}周で決まらなければ、マスの多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => ({
    ...partyBase(players, names),
    seed,
    owner: Array(G.cols * G.rows).fill(-1),
    locked: Array(G.cols * G.rows).fill(false),
    turn: 0,
    rolls: 0,
    dice: rollOf(seed, 0),
    rounds: 0,
    winners: [],
    over: false,
    last: null,
  }),
  ...turnRules(isOver, (s, a, player) => {
    const spots = spotsOf(s);
    let owner = s.owner;
    let locked = s.locked;
    let last: DiceGridState["last"];
    const dice = diceOf(s);
    if (a?.type === "pass") {
      if (spots.length) return { ok: false, reason: "取れるマスがあります" };
      last = { seat: player, dice, at: -1, kind: "pass", from: -1 };
    } else if (a?.type === "take") {
      if (!spots.includes(a.at)) return { ok: false, reason: "そのマスは取れません" };
      const from = s.owner[a.at];
      if (from === player) {
        locked = s.locked.map((x, i) => x || i === a.at);
      } else {
        owner = s.owner.map((o, i) => (i === a.at ? player : o));
      }
      last = { seat: player, dice, at: a.at, kind: from === player ? "lock" : from >= 0 ? "steal" : "take", from };
    } else return { ok: false, reason: "その操作はできません" };
    const turn = nextSeat(s, player);
    const rounds = turn === 0 ? s.rounds + 1 : s.rounds;
    const winners = longest(owner, player) >= LINE ? [player] : [];
    const over = winners.length > 0 || rounds >= MAX_ROUNDS;
    return { ok: true, state: { ...s, owner, locked, turn, rolls: s.rolls + 1, dice: rollOf(s.seed, s.rolls + 1), rounds, winners, over, last } };
  }),
  view: hideSeed,
  getResult: (s): GameResult | null => {
    if (!s.over) return null;
    const label = (i: number) => labelOf(s.names, i);
    const counts = Array.from({ length: s.players }, (_, p) => cellsOf(s, p));
    if (s.winners.length === 0) return rankResult(counts, label, "マス", "決まった回数になりました。マスの数で決めます");
    const details = s.winners.map((p) => `${label(p)}　${LINE}つ並んだ`);
    return s.winners.length === 1
      ? { winner: s.winners[0], reason: `${LINE}つ並びました`, details }
      : { winner: null, winners: s.winners, reason: `${LINE}つ並びました`, details };
  },
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const spots = spotsOf(s);
    if (!spots.length) return { type: "pass" };
    return {
      type: "take",
      at: pickBest(
        spots,
        (i) => {
          const from = s.owner[i];
          if (from === p) return 1 + longest(s.owner, p) + rand(); // 固める
          const after = s.owner.map((o, k) => (k === i ? p : o));
          const mine = longest(after, p) * 3;
          const hurt = from >= 0 ? (longest(s.owner, from) - longest(after, from)) * 3 + 1 : 0;
          return mine + hurt + rand() * 2;
        },
        rand,
      ),
    };
  },
});

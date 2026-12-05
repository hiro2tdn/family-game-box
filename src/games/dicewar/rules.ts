import { pickBest } from "../../platform/kit/cpu";
import { floodFrom, neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { diceRoll, mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * サイコロ合戦：マスごとにサイコロがつまれた陣地を取りあう。となりのマスにせめこみ、サイコロの合計が大きければ勝ち。
 * 番のおわりに、つながった陣地の広さだけサイコロがふえる
 */
export const G = { cols: 5, rows: 6 };
export const MAX_DICE = 8;
export const MAX_TURNS = 25;

export interface DiceWarState extends PartyBase {
  seed: number;
  owner: number[];
  dice: number[];
  turn: number;
  turns: number;
  rolls: number;
  last: { seat: number; from: number; to: number; atk: number[]; def: number[]; win: boolean } | { seat: number; gain: number } | null;
}
export type DiceWarAction = { type: "attack"; from: number; to: number } | { type: "end" };

export const cellsOf = (s: DiceWarState, p: number) => s.owner.filter((o) => o === p).length;
const inPlay = (s: DiceWarState) => Array.from({ length: s.players }, (_, p) => p).filter((p) => cellsOf(s, p) > 0);
export const isOver = (s: DiceWarState) => inPlay(s).length <= 1 || s.turns >= MAX_TURNS * s.players;
/** いちばん大きい、つながった陣地の広さ */
export function largest(s: DiceWarState, p: number): number {
  let best = 0;
  const seen = new Set<number>();
  s.owner.forEach((o, i) => {
    if (o !== p || seen.has(i)) return;
    const g = floodFrom(G, i, (j) => s.owner[j] === p);
    g.forEach((j) => seen.add(j));
    best = Math.max(best, g.length);
  });
  return best;
}
export const canAttack = (s: DiceWarState, p: number, from: number, to: number) =>
  s.owner[from] === p && s.dice[from] >= 2 && s.owner[to] !== p && neighborsOf(G, from).includes(to);

export const rules = defineRules<DiceWarState, DiceWarAction, Record<string, never>>({
  id: "dicewar",
  name: "サイコロ合戦",
  category: "dice",
  description: "サイコロがつまれた陣地を取りあう。せめこんでサイコロの合計が大きければ勝ち。陣地を広げた人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "盤のマスは、みんなの陣地に分かれていて、それぞれサイコロがつまれています（数字がサイコロの数）。",
    "自分の番に、サイコロが2こ以上ある自分のマスから、となり（たて・よこ）のほかの人のマスにせめこめます。何回でもせめられます。",
    "両方のマスのサイコロを全部ふって、せめた方の合計が大きければ勝ち。サイコロを1こだけのこして、のこりがうつります。同じか小さければ負けで、せめたマスはサイコロ1こになります。",
    `「おわる」で番をおわると、つながったいちばん広い陣地のマスの数だけ、自分のマスにサイコロがふえます（1マス${MAX_DICE}こまで）。`,
    `ほかの人の陣地を全部取った人の勝ち。1人${MAX_TURNS}回ずつでおわらないときは、マスの多い人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const rand = seededRandom(seed);
    const n = G.cols * G.rows;
    // マスを順番にくばり、サイコロもくばる
    const order = shuffled(Array.from({ length: n }, (_, i) => i), rand);
    const owner = Array(n).fill(-1);
    order.forEach((i, k) => (owner[i] = k % base.players));
    const dice = Array(n).fill(1);
    for (let p = 0; p < base.players; p++) {
      const mine = order.filter((i) => owner[i] === p);
      for (let k = 0; k < mine.length; k++) {
        const i = mine[Math.floor(rand() * mine.length)];
        dice[i] = Math.min(4, dice[i] + 1);
      }
    }
    return { ...base, seed, owner, dice, turn: 0, turns: 0, rolls: 0, last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type === "attack") {
      if (!canAttack(s, player, a.from, a.to)) return { ok: false, reason: "そこにはせめられません" };
      const atk = diceRoll(mixSeed(s.seed, s.rolls * 2), s.dice[a.from]);
      const def = diceRoll(mixSeed(s.seed, s.rolls * 2 + 1), s.dice[a.to]);
      const win = atk.reduce((x, y) => x + y, 0) > def.reduce((x, y) => x + y, 0);
      const owner = s.owner.map((o, i) => (i === a.to && win ? player : o));
      const dice = s.dice.map((d, i) => (i === a.from ? 1 : i === a.to && win ? s.dice[a.from] - 1 : d));
      return { ok: true, state: { ...s, owner, dice, rolls: s.rolls + 1, last: { seat: player, from: a.from, to: a.to, atk, def, win } } };
    }
    if (a?.type === "end") {
      const gain = largest(s, player);
      const rand = seededRandom(mixSeed(s.seed, 9000 + s.turns));
      const dice = [...s.dice];
      const mine = s.owner.map((o, i) => (o === player ? i : -1)).filter((i) => i >= 0);
      for (let k = 0; k < gain; k++) {
        const room = mine.filter((i) => dice[i] < MAX_DICE);
        if (!room.length) break;
        dice[room[Math.floor(rand() * room.length)]]++;
      }
      let turn = nextSeat(s, player);
      for (let k = 0; k < s.players && cellsOf(s, turn) === 0; k++) turn = nextSeat(s, turn);
      return { ok: true, state: { ...s, dice, turn, turns: s.turns + 1, last: { seat: player, gain } } };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(Array.from({ length: s.players }, (_, p) => cellsOf(s, p)), (i) => labelOf(s.names, i), "マス", "陣地のマスの数") : null),
  // CPU：自分のサイコロが相手より多いところだけせめる（いちばん差の大きいところ）。なければおわる
  cpuAction: (s, p, seed) => {
    const moves: { from: number; to: number }[] = [];
    s.owner.forEach((o, from) => {
      if (o === p && s.dice[from] >= 2) for (const to of neighborsOf(G, from)) if (s.owner[to] !== p && s.dice[from] > s.dice[to]) moves.push({ from, to });
    });
    if (!moves.length) return { type: "end" };
    const m = pickBest(moves, (x) => s.dice[x.from] - s.dice[x.to], seededRandom(seed));
    return { type: "attack", ...m };
  },
});

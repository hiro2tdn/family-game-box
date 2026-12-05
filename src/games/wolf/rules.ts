import { DUO_HOWTO, duoBase, duoRules, searchBest, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * おおかみとひつじ：8×8の黒いマスだけを使う。席0 はひつじ4ひき、席1 はおおかみ1ぴき。
 * ひつじはななめ前にだけ、おおかみはななめのどちらへも1マス進む。取ることはない。
 * おおかみがいちばん下の列（ひつじのスタート）に着いたらおおかみの勝ち、おおかみを動けなくしたらひつじの勝ち
 */
export const N = 8;
export const SHEEP = 0;
export const WOLF = 1;

export interface WolfState extends DuoBase {
  wolf: number;
  sheep: number[];
  turn: number;
  moves: number;
  last: { from: number; to: number } | null;
  winner: number | null;
}
export type WolfAction = { type: "move"; from: number; to: number };

const rc = (i: number) => [Math.floor(i / N), i % N] as const;
const at = (r: number, c: number) => r * N + c;
const inside = (r: number, c: number) => r >= 0 && r < N && c >= 0 && c < N;
const taken = (s: WolfState, i: number) => i === s.wolf || s.sheep.includes(i);

export function stepsFrom(s: WolfState, from: number): number[] {
  const isWolf = from === s.wolf;
  if (!isWolf && !s.sheep.includes(from)) return [];
  const [r, c] = rc(from);
  const drs = isWolf ? [-1, 1] : [-1];
  const out: number[] = [];
  for (const dr of drs)
    for (const dc of [-1, 1]) {
      if (inside(r + dr, c + dc) && !taken(s, at(r + dr, c + dc))) out.push(at(r + dr, c + dc));
    }
  return out;
}

export function movesOf(s: WolfState, seat: number): WolfAction[] {
  const froms = seat === WOLF ? [s.wolf] : s.sheep;
  return froms.flatMap((from) => stepsFrom(s, from).map((to) => ({ type: "move" as const, from, to })));
}

function play(s: WolfState, a: WolfAction, seat: number): WolfState {
  const next: WolfState =
    seat === WOLF
      ? { ...s, wolf: a.to, turn: SHEEP, moves: s.moves + 1, last: { from: a.from, to: a.to } }
      : { ...s, sheep: s.sheep.map((x) => (x === a.from ? a.to : x)), turn: WOLF, moves: s.moves + 1, last: { from: a.from, to: a.to } };
  let winner: number | null = null;
  if (rc(next.wolf)[0] === N - 1) winner = WOLF;
  else if (movesOf(next, WOLF).length === 0) winner = SHEEP;
  else if (movesOf(next, SHEEP).length === 0) winner = WOLF;
  return { ...next, winner };
}

/** おおかみが下の列まで行くのに、あと何歩か（ひつじは動かないとして。行けなければ 99） */
export function wolfDistance(s: WolfState): number {
  const dist = new Map([[s.wolf, 0]]);
  const queue = [s.wolf];
  while (queue.length) {
    const i = queue.shift()!;
    const [r, c] = rc(i);
    if (r === N - 1) return dist.get(i)!;
    for (const dr of [-1, 1])
      for (const dc of [-1, 1]) {
        const j = at(r + dr, c + dc);
        if (inside(r + dr, c + dc) && !s.sheep.includes(j) && !dist.has(j)) {
          dist.set(j, dist.get(i)! + 1);
          queue.push(j);
        }
      }
  }
  return 99;
}

function evaluate(s: WolfState, me: number): number {
  if (s.winner !== null) return s.winner === me ? 10000 - s.moves : -10000 + s.moves;
  // おおかみから見た点：下に近いほど・動けるマスが多いほどよい
  const v = (99 - wolfDistance(s)) * 10 + stepsFrom(s, s.wolf).length * 3 + rc(s.wolf)[0] * 2;
  return me === WOLF ? v : -v;
}

export const rules = defineRules<WolfState, WolfAction, Record<string, never>>({
  id: "wolf",
  name: "おおかみとひつじ",
  ...duoRules(),
  playerNames: ["ひつじ", "おおかみ"],
  description: "4ひきのひつじと、1ぴきのおおかみ。ひつじはおおかみをかこんで動けなくしたら勝ち、おおかみはすりぬけたら勝ち（2人で対戦。ひとりなら CPU と）",
  howToPlay: [
    "1人はひつじ（4ひき）、もう1人はおおかみ（1ぴき）。どちらになるかは、はじめにランダムで決まります。先に動くのはおおかみです。",
    "黒いマスだけを、ななめに1マスずつ進みます。ひつじはななめ前（上）にだけ、おおかみはななめのどちらにも進めます。",
    "取ったり、とびこえたりはしません。",
    "おおかみが、いちばん下の列（ひつじのスタート）に着いたら、おおかみの勝ち。",
    "ひつじが、おおかみをかこんで動けなくしたら、ひつじの勝ち。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => ({
    ...duoBase(names),
    wolf: at(0, 3),
    sheep: [at(N - 1, 0), at(N - 1, 2), at(N - 1, 4), at(N - 1, 6)],
    turn: WOLF,
    moves: 0,
    last: null,
    winner: null,
  }),
  applyAction: (s, a, player) => {
    if (s.winner !== null) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "move" || !movesOf(s, player).some((m) => m.from === a.from && m.to === a.to)) return { ok: false, reason: "そこには進めません" };
    return { ok: true, state: play(s, { type: "move", from: a.from, to: a.to }, player) };
  },
  getTurn: (s) => (s.winner !== null ? -1 : s.turn),
  getResult: (s) =>
    s.winner === null
      ? null
      : {
          winner: s.winner,
          reason:
            s.winner === WOLF
              ? `おおかみ（${labelOf(s.names, WOLF)}）がすりぬけた！`
              : `ひつじ（${labelOf(s.names, SHEEP)}）がおおかみをつかまえた！`,
        },
  cpuAction: (s, p, seed) =>
    searchBest(s, p, {
      moves: (st) => movesOf(st, st.turn),
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: p === SHEEP ? 6 : 5,
      rand: seededRandom(seed),
    }),
});

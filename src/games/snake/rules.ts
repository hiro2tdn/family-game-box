import { pickBest } from "../../platform/kit/cpu";
import { floodFrom, idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * へびのじんち：みんなのへびが同時に1マスずつ進む。通ったあとは壁になる。
 * かべ・だれかのあと・ほかのへびの頭にぶつかったらアウト。最後までのこった人の勝ち
 */
export const G = { cols: 9, rows: 11 };
export const MAX_STEPS = 99;
export const DIRS = [
  { id: "up", dr: -1, dc: 0, name: "うえ" },
  { id: "right", dr: 0, dc: 1, name: "みぎ" },
  { id: "down", dr: 1, dc: 0, name: "した" },
  { id: "left", dr: 0, dc: -1, name: "ひだり" },
] as const;
export type Dir = 0 | 1 | 2 | 3;

export interface SnakeState extends PartyBase {
  /** マスごとに、通った席（なければ -1） */
  cells: number[];
  heads: number[];
  dirs: Dir[];
  /** アウトになったステップ（のこっていれば -1） */
  outAt: number[];
  picks: (Dir | null)[];
  step: number;
}
export type SnakeAction = { type: "turn"; dir: Dir };

const START = [
  { r: 9, c: 1, d: 0 },
  { r: 1, c: 7, d: 2 },
  { r: 1, c: 1, d: 1 },
  { r: 9, c: 7, d: 3 },
] as const;

export const alive = (s: SnakeState) => s.outAt.map((o, i) => (o < 0 ? i : -1)).filter((i) => i >= 0);
export const isOver = (s: SnakeState) => alive(s).length <= 1 || s.step >= MAX_STEPS;
/** 向きをかえられる方向（うしろにはもどれない） */
export const turnsOf = (s: SnakeState, p: number): Dir[] => ([0, 1, 2, 3] as Dir[]).filter((d) => d !== (s.dirs[p] + 2) % 4);
export const nextCell = (head: number, d: Dir): number => {
  const { r, c } = rcOf(G, head);
  const [nr, nc] = [r + DIRS[d].dr, c + DIRS[d].dc];
  return inGrid(G, nr, nc) ? idxOf(G, nr, nc) : -1;
};

function move(s: SnakeState, picks: Dir[]): SnakeState {
  const live = alive(s);
  const next = s.heads.map((h, p) => (live.includes(p) ? nextCell(h, picks[p]) : -1));
  const outAt = [...s.outAt];
  for (const p of live) {
    const n = next[p];
    const crash = n < 0 || s.cells[n] >= 0 || live.some((q) => q !== p && (next[q] === n || (next[q] === s.heads[p] && n === s.heads[q])));
    if (crash) outAt[p] = s.step;
  }
  const cells = [...s.cells];
  const heads = s.heads.map((h, p) => (outAt[p] < 0 ? next[p] : h));
  heads.forEach((h, p) => {
    if (outAt[p] < 0) cells[h] = p;
  });
  return { ...s, cells, heads, dirs: s.dirs.map((d, p) => (live.includes(p) ? picks[p] : d)) as Dir[], outAt, picks: s.picks.map(() => null), step: s.step + 1 };
}

/** その向きに進んだあと、動けるマスの広さ（CPU の目安） */
export function roomAfter(s: SnakeState, p: number, d: Dir): number {
  const n = nextCell(s.heads[p], d);
  if (n < 0 || s.cells[n] >= 0) return -1;
  return floodFrom(G, n, (i) => s.cells[i] < 0).length;
}

export const rules = defineRules<SnakeState, SnakeAction, Record<string, never>>({
  id: "snake",
  name: "へびのじんち",
  category: "board",
  description: "みんなのへびが同時に進み、通ったあとは壁になる。ぶつからずに最後までのこった人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "みんな同時に、へびの進む向き（うえ・みぎ・した・ひだり）をえらびます。うしろにはもどれません。",
    "みんながえらんだら、そろって1マス進みます。通ったあとは、ずっと壁になります。",
    "まわりの壁・だれかの通ったあと・ほかのへびの頭にぶつかったらアウト。",
    `最後までのこった人の勝ち。${MAX_STEPS}歩でおわったら、のこっている人みんなの勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const cells = Array(G.cols * G.rows).fill(-1);
    const heads = START.slice(0, base.players).map((x) => idxOf(G, x.r, x.c));
    heads.forEach((h, p) => (cells[h] = p));
    return { ...base, cells, heads, dirs: START.slice(0, base.players).map((x) => x.d as Dir), outAt: Array(base.players).fill(-1), picks: Array(base.players).fill(null), step: 0 };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.outAt[player] >= 0) return { ok: false, reason: "アウトになりました" };
    if (s.picks[player] !== null) return { ok: false, reason: "もうえらびました" };
    if (a?.type !== "turn" || !turnsOf(s, player).includes(a.dir)) return { ok: false, reason: "その向きにはすすめません" };
    const picks = s.picks.map((x, i) => (i === player ? a.dir : x));
    const live = alive(s);
    if (live.some((p) => picks[p] === null)) return { ok: true, state: { ...s, picks } };
    return { ok: true, state: move(s, picks.map((x, i) => x ?? s.dirs[i]) as Dir[]) };
  },
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : alive(s).filter((p) => s.picks[p] === null)),
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          s.outAt.map((o) => (o < 0 ? s.step : o)),
          (i) => labelOf(s.names, i),
          "歩",
          alive(s).length === 1 ? `最後までのこったのは ${labelOf(s.names, alive(s)[0])}` : alive(s).length ? `${MAX_STEPS}歩たちました` : "みんないっしょにアウト",
        )
      : null,
  // CPU：進んだあとに動ける広さがいちばん大きい向き（ほかのへびの頭のとなりはさける）
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const risky = new Set(alive(s).filter((q) => q !== p).flatMap((q) => ([0, 1, 2, 3] as Dir[]).map((d) => nextCell(s.heads[q], d))));
    const dir = pickBest(turnsOf(s, p), (d) => roomAfter(s, p, d) - (risky.has(nextCell(s.heads[p], d)) ? 8 : 0) + rand() * 0.5, rand);
    return { type: "turn", dir };
  },
});

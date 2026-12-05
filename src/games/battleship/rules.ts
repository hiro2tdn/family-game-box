import { pick, pickBest } from "../../platform/kit/cpu";
import { idxOf, neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * ふねさがし：みんなの海に、ふねがかくれている（場所はシードで決まる）。
 * ほかの人の海のマスをえらんでうつ。当たったらもう1回。ふねが全部しずんだ人はおしまい。最後までのこった人の勝ち
 */
export const G = { cols: 6, rows: 6 };
export const SHIPS = [3, 2, 2];
export const CELLS = SHIPS.reduce((a, b) => a + b, 0);

export interface ShipsState extends PartyBase {
  /** 席ごとの海：ふねの番号（なければ -1） */
  seas: number[][];
  /** 席ごとの海：うった席（まだなら -1） */
  shots: number[][];
  turn: number;
  hits: number[];
  last: { seat: number; target: number; at: number; hit: boolean; sunk: boolean } | null;
}
export type ShipsAction = { type: "shoot"; target: number; at: number };

function placeShips(rand: () => number): number[] {
  for (;;) {
    const sea = Array(G.cols * G.rows).fill(-1);
    let ok = true;
    SHIPS.forEach((len, k) => {
      if (!ok) return;
      for (let t = 0; t < 50; t++) {
        const flat = rand() < 0.5;
        const r = Math.floor(rand() * (flat ? G.rows : G.rows - len + 1));
        const c = Math.floor(rand() * (flat ? G.cols - len + 1 : G.cols));
        const cells = Array.from({ length: len }, (_, j) => idxOf(G, flat ? r : r + j, flat ? c + j : c));
        if (cells.every((i) => sea[i] < 0)) {
          cells.forEach((i) => (sea[i] = k));
          return;
        }
      }
      ok = false;
    });
    if (ok) return sea;
  }
}

export const leftOf = (s: ShipsState, p: number) => s.seas[p].filter((k, i) => k >= 0 && s.shots[p][i] < 0).length;
const alive = (s: ShipsState) => Array.from({ length: s.players }, (_, p) => p).filter((p) => leftOf(s, p) > 0);
export const isOver = (s: ShipsState) => alive(s).length <= 1;
export const sunk = (s: ShipsState, p: number, ship: number) => s.seas[p].every((k, i) => k !== ship || s.shots[p][i] >= 0);

export const rules = defineRules<ShipsState, ShipsAction, Record<string, never>>({
  id: "battleship",
  name: "ふねさがし",
  category: "board",
  description: "ほかの人の海にかくれたふねを、マスをえらんでうって見つける。ふねが最後までのこった人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    `みんなの海（${G.cols}×${G.rows}）に、ふねが3そう（3マス・2マス・2マス）かくれています。自分のふねの場所は、下の小さな海で見られます。`,
    "自分の番に、うつ相手とマスをえらびます。当たったら、もう1回うてます。",
    "ふねが全部しずんだ人はおしまい。ふねが最後までのこった人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const seas = Array.from({ length: base.players }, (_, p) => placeShips(seededRandom(mixSeed(seed, p))));
    return { ...base, seas, shots: seas.map((s) => s.map(() => -1)), turn: 0, hits: Array(base.players).fill(0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "shoot" || a.target === player || !alive(s).includes(a.target) || !(a.at >= 0 && a.at < G.cols * G.rows) || s.shots[a.target]?.[a.at] >= 0) {
      return { ok: false, reason: "そこはうてません" };
    }
    const shots = s.shots.map((sh, p) => (p === a.target ? sh.map((x, i) => (i === a.at ? player : x)) : sh));
    const hit = s.seas[a.target][a.at] >= 0;
    const next: ShipsState = { ...s, shots, hits: s.hits.map((x, i) => (i === player && hit ? x + 1 : x)) };
    const isSunk = hit && sunk(next, a.target, s.seas[a.target][a.at]);
    let turn = hit && !isOver(next) ? player : nextSeat(s, player);
    for (let k = 0; k < s.players && leftOf(next, turn) === 0; k++) turn = nextSeat(s, turn);
    return { ok: true, state: { ...next, turn, last: { seat: player, target: a.target, at: a.at, hit, sunk: isSunk } } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          Array.from({ length: s.players }, (_, p) => leftOf(s, p) * 100 + s.hits[p]),
          (i) => labelOf(s.names, i),
          "",
          `最後までのこったのは ${labelOf(s.names, alive(s)[0] ?? 0)}`,
          false,
          (v) => `のこり${Math.floor(v / 100)}マス・当てた${v % 100}`,
        )
      : null,
  // CPU：当たったのにまだしずんでいないふねのとなりをうつ。なければ、のこりの多い人の海の、市松もようのマス
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const targets = alive(s).filter((q) => q !== p);
    for (const q of targets) {
      const open = s.shots[q].map((sh, i) => (sh >= 0 && s.seas[q][i] >= 0 && !sunk(s, q, s.seas[q][i]) ? i : -1)).filter((i) => i >= 0);
      const near = [...new Set(open.flatMap((i) => neighborsOf(G, i)))].filter((i) => s.shots[q][i] < 0);
      if (near.length) return { type: "shoot", target: q, at: pick(near, rand) };
    }
    const q = pickBest(targets, (t) => leftOf(s, t), rand);
    const free = s.shots[q].map((sh, i) => (sh < 0 ? i : -1)).filter((i) => i >= 0);
    const even = free.filter((i) => (Math.floor(i / G.cols) + (i % G.cols)) % 2 === 0);
    return { type: "shoot", target: q, at: pick(even.length ? even : free, rand) };
  },
});

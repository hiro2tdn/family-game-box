import { pick, pickBest } from "../../platform/kit/cpu";
import { idxOf, neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN } from "../../platform/kit/hide";

/**
 * 船探し：最初にみんなが同時に、自分の海に船をこっそり置く。
 * そのあと順番に、ほかの人の海のマスを選んでうつ。当たったらもう1回。船が全部しずんだ人はおしまい。最後まで残った人の勝ち
 */
export const G = { cols: 6, rows: 6 };
export const SHIPS = [3, 2, 2];
export const CELLS = SHIPS.reduce((a, b) => a + b, 0);

/** 船1そうの置き方：いちばん左上のマスと、横向きか */
export type ShipPlace = { at: number; flat: boolean };

export interface ShipsState extends PartyBase {
  /** 席ごとの海：船の番号（なければ -1）。まだ置いていない席は null */
  seas: (number[] | null)[];
  /** 席ごとの海：うった席（まだなら -1） */
  shots: number[][];
  turn: number;
  hits: number[];
  last: { seat: number; target: number; at: number; hit: boolean; sunk: boolean } | null;
}
export type ShipsAction = { type: "place"; ships: ShipPlace[] } | { type: "shoot"; target: number; at: number };

/** 船 k を place に置いたときのマス（海からはみ出すなら null） */
export function shipCells(k: number, place: ShipPlace): number[] | null {
  const len = SHIPS[k];
  const r = Math.floor(place.at / G.cols);
  const c = place.at % G.cols;
  if (!Number.isInteger(place.at) || place.at < 0 || r >= G.rows) return null;
  if (place.flat ? c + len > G.cols : r + len > G.rows) return null;
  return Array.from({ length: len }, (_, j) => idxOf(G, place.flat ? r : r + j, place.flat ? c + j : c));
}

/** 船の置き方から海を作る（数が合わない・はみ出す・重なるなら null） */
export function layoutSea(ships: unknown): number[] | null {
  if (!Array.isArray(ships) || ships.length !== SHIPS.length) return null;
  const sea: number[] = Array(G.cols * G.rows).fill(-1);
  for (let k = 0; k < SHIPS.length; k++) {
    const p = ships[k] as ShipPlace;
    const cells = p && typeof p.flat === "boolean" ? shipCells(k, p) : null;
    if (!cells || cells.some((i) => sea[i] >= 0)) return null;
    cells.forEach((i) => (sea[i] = k));
  }
  return sea;
}

/** ばらばらに船を置く（CPU と、置く画面の最初の並び） */
export function randomShips(rand: () => number): ShipPlace[] {
  for (;;) {
    const ships: ShipPlace[] = [];
    const used = new Set<number>();
    for (let k = 0; k < SHIPS.length; k++) {
      for (let t = 0; t < 50 && ships.length === k; t++) {
        const place = { at: Math.floor(rand() * G.cols * G.rows), flat: rand() < 0.5 };
        const cells = shipCells(k, place);
        if (cells && cells.every((i) => !used.has(i))) {
          ships.push(place);
          cells.forEach((i) => used.add(i));
        }
      }
    }
    if (ships.length === SHIPS.length) return ships;
  }
}

/** みんなが船を置いた（うち合いが始まっている） */
export const ready = (s: ShipsState) => s.seas.every((x) => x !== null);
/** 残りの船のマス。うたれた船のマスだけで数える（見え方では、ほかの人のうたれていないマスは隠してあるため） */
export const leftOf = (s: ShipsState, p: number) => {
  const sea = s.seas[p];
  return sea ? CELLS - sea.filter((k, i) => k >= 0 && s.shots[p][i] >= 0).length : CELLS;
};
const alive = (s: ShipsState) => Array.from({ length: s.players }, (_, p) => p).filter((p) => leftOf(s, p) > 0);
export const isOver = (s: ShipsState) => ready(s) && alive(s).length <= 1;
/** 船がしずんだ（その船のマスが全部うたれた。うたれたマスだけで数える） */
export const sunk = (s: ShipsState, p: number, ship: number) =>
  ship >= 0 && !!s.seas[p] && s.seas[p]!.filter((k, i) => k === ship && s.shots[p][i] >= 0).length === SHIPS[ship];

export const rules = defineRules<ShipsState, ShipsAction, Record<string, never>>({
  id: "battleship",
  name: "船探し",
  category: "deduce",
  description: "自分の海に船をこっそり置いて、相手の海の船をうって見つける。船が最後まで残った人の勝ち",
  howToPlay: [
    `最初に、自分の海（${G.cols}×${G.rows}）に船を3そう（3マス・2マス・2マス）置きます。相手には見えません。みんなが置き終わったら始まります。`,
    "置き方：船を選んでからマスを押すと、そこに動きます。「向きを変える」で縦と横が入れかわります。「おまかせ」でばらばらに置けます。",
    "自分の番に、うつ相手とマスを選びます。当たったら、もう1回うてます。自分の船の場所とうたれたところは、下の小さな海で見られます。",
    "船が全部しずんだ人はおしまい。船が最後まで残った人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const seas = Array.from({ length: base.players }, () => null);
    return { ...base, seas, shots: seas.map(() => Array(G.cols * G.rows).fill(-1)), turn: 0, hits: Array(base.players).fill(0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type === "place") {
      if (s.seas[player]) return { ok: false, reason: "船はもう置きました" };
      const sea = layoutSea(a.ships);
      if (!sea) return { ok: false, reason: "船が重ならないように、海の中に置いてね" };
      return { ok: true, state: { ...s, seas: s.seas.map((x, p) => (p === player ? sea : x)) } };
    }
    if (!ready(s)) return { ok: false, reason: "みんなが船を置くのを待ってね" };
    if (player !== s.turn) return { ok: false, reason: "まだ番ではありません" };
    if (a?.type !== "shoot" || a.target === player || !alive(s).includes(a.target) || !(a.at >= 0 && a.at < G.cols * G.rows) || s.shots[a.target]?.[a.at] >= 0) {
      return { ok: false, reason: "そこはうてません" };
    }
    const sea = s.seas[a.target]!;
    const shots = s.shots.map((sh, p) => (p === a.target ? sh.map((x, i) => (i === a.at ? player : x)) : sh));
    const hit = sea[a.at] >= 0;
    const next: ShipsState = { ...s, shots, hits: s.hits.map((x, i) => (i === player && hit ? x + 1 : x)) };
    const isSunk = hit && sunk(next, a.target, sea[a.at]);
    let turn = hit && !isOver(next) ? player : nextSeat(s, player);
    for (let k = 0; k < s.players && leftOf(next, turn) === 0; k++) turn = nextSeat(s, turn);
    return { ok: true, state: { ...next, turn, last: { seat: player, target: a.target, at: a.at, hit, sunk: isSunk } } };
  },
  // ほかの人の海は、うたれていないマスを隠す（船がないのと同じ -1。置いたかどうかはわかる）
  view: (s, seat) => ({ ...s, seas: s.seas.map((sea, p) => (sea && p !== seat ? sea.map((k, i) => (s.shots[p][i] >= 0 ? k : HIDDEN)) : sea)) }),
  getTurn: (s) => (isOver(s) || !ready(s) ? -1 : s.turn),
  getActors: (s) => (isOver(s) ? [] : ready(s) ? [s.turn] : s.seas.flatMap((x, p) => (x ? [] : [p]))),
  getResult: (s) =>
    isOver(s)
      ? rankResult(
          Array.from({ length: s.players }, (_, p) => leftOf(s, p) * 100 + s.hits[p]),
          (i) => labelOf(s.names, i),
          "",
          `最後まで残ったのは ${labelOf(s.names, alive(s)[0] ?? 0)}`,
          false,
          (v) => `残り${Math.floor(v / 100)}マス・当てた${v % 100}`,
        )
      : null,
  // CPU：船はばらばらに置く。うつときは、当たったのにまだしずんでいない船の続き（2つ当たっていれば同じ列）をうつ。
  // なければ、残りの多い人の海の、市松もようのマス
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    if (!s.seas[p]) return { type: "place", ships: randomShips(rand) };
    const targets = alive(s).filter((q) => q !== p);
    for (const q of targets) {
      const sea = s.seas[q]!;
      const open = s.shots[q].map((sh, i) => (sh >= 0 && sea[i] >= 0 && !sunk(s, q, sea[i]) ? i : -1)).filter((i) => i >= 0);
      const near = [...new Set(open.flatMap((i) => neighborsOf(G, i)))].filter((i) => s.shots[q][i] < 0);
      const inLine = near.filter((i) => open.filter((h) => Math.floor(h / G.cols) === Math.floor(i / G.cols) || h % G.cols === i % G.cols).length >= 2);
      if (near.length) return { type: "shoot", target: q, at: pick(inLine.length ? inLine : near, rand) };
    }
    const q = pickBest(targets, (t) => leftOf(s, t), rand);
    const free = s.shots[q].map((sh, i) => (sh < 0 ? i : -1)).filter((i) => i >= 0);
    const even = free.filter((i) => (Math.floor(i / G.cols) + (i % G.cols)) % 2 === 0);
    return { type: "shoot", target: q, at: pick(even.length ? even : free, rand) };
  },
});

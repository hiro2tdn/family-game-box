import { pickBest } from "../../platform/kit/cpu";
import { neighborsOf } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { defineRules, type GameResult } from "../../platform/types";
import { HIDDEN } from "../../platform/kit/hide";

/**
 * ドロボウを探せ：1人がドロボウ、ほかの人はけいさつ。ドロボウの場所はドロボウ本人にしか見えない（ときどき見える）。
 * けいさつは協力して、ドロボウのいるマスに入ればつかまえる。ドロボウは決まった回数にげきれば勝ち
 */
export const G = { cols: 7, rows: 7 };
/** 町の地図（# は建物で通れない） */
const MAP = [
  ".......",
  ".#.#.#.",
  ".......",
  ".#.#.#.",
  ".......",
  ".#.#.#.",
  ".......",
].join("");
export const WALL = Array.from(MAP, (ch) => ch === "#");
/** ドロボウがこの回数うごいたあと、場所が見える */
export const REVEAL = [3, 6, 9, 12];
/** ドロボウがこの回数にげきれば勝ち（けいさつの人数で変える） */
export const ESCAPE: Record<number, number> = { 3: 14, 4: 10 };
/** けいさつのスタート（下の段） */
const POLICE_START = [44, 48, 42];
/** ドロボウのスタートの候補（上の方） */
const THIEF_START = [2, 3, 4, 14, 16, 18, 20];

export interface ThiefState extends PartyBase {
  thief: number;
  /** 席ごとの場所 */
  pos: number[];
  turn: number;
  /** ドロボウがうごいた回数 */
  moves: number;
  /** 最後に見えたドロボウの場所と、そのときのうごいた回数 */
  seen: { at: number; moves: number };
  /** けいさつから見て、ドロボウがいるかもしれないマス */
  maybe: number[];
  /** つかまえたけいさつ（-1 はまだ） */
  catcher: number;
  last: { seat: number; from: number; to: number } | null;
}
export type ThiefAction = { type: "move"; to: number } | { type: "stay" };

const ok = (i: number) => !WALL[i];
export const stepsOf = (i: number) => neighborsOf(G, i).filter(ok);
export const policeOf = (s: ThiefState) => Array.from({ length: s.players }, (_, p) => p).filter((p) => p !== s.thief);
const policeCells = (s: ThiefState, pos = s.pos) => policeOf(s).map((p) => pos[p]);
/** ドロボウが行けるマス（けいさつのいるマスには入れない） */
export const thiefMoves = (s: ThiefState) => stepsOf(s.pos[s.thief]).filter((i) => !policeCells(s).includes(i));
export const isOver = (s: ThiefState) => s.catcher >= 0 || s.moves >= ESCAPE[s.players];

/** 道の上での距離（建物をよける） */
const DIST: number[][] = WALL.map((_, from) => {
  const d = Array(WALL.length).fill(99);
  if (WALL[from]) return d;
  d[from] = 0;
  const q = [from];
  while (q.length) {
    const i = q.shift()!;
    for (const j of stepsOf(i)) {
      if (d[j] > d[i] + 1) {
        d[j] = d[i] + 1;
        q.push(j);
      }
    }
  }
  return d;
});
export const dist = (a: number, b: number) => DIST[a][b];

export const rules = defineRules<ThiefState, ThiefAction, Record<string, never>>({
  id: "thief",
  name: "ドロボウを探せ",
  category: "deduce",
  description: "1人がドロボウ、ほかの人はけいさつ。ドロボウの場所はドロボウにしか見えない。けいさつは協力して追いつめよう",
  howToPlay: [
    "ゲームの最初に、だれか1人がドロボウになります。ほかの人はけいさつで、みんなで協力します。",
    "ドロボウの場所は、ドロボウ本人にしか見えません。最初と、ドロボウが3回うごくごとに、みんなに見えます。",
    "ドロボウ → けいさつ（席の順）の順にうごきます。1回に縦か横へ1マス。建物（黒いマス）は通れません。ドロボウは止まれず、けいさつのいるマスにも入れません。けいさつは止まってもかまいません。",
    "けいさつの画面では、ドロボウがいるかもしれないマスが光ります。",
    `けいさつがドロボウのいるマスに入ればけいさつの勝ち。ドロボウが ${ESCAPE[3]}回（けいさつが3人なら ${ESCAPE[4]}回）にげきればドロボウの勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, 3);
    const rand = seededRandom(seed);
    const thief = Math.floor(rand() * base.players);
    const start = THIEF_START[Math.floor(rand() * THIEF_START.length)];
    let k = 0;
    const pos = Array.from({ length: base.players }, (_, p) => (p === thief ? start : POLICE_START[k++]));
    return { ...base, thief, pos, turn: thief, moves: 0, seen: { at: start, moves: 0 }, maybe: [start], catcher: -1, last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    const from = s.pos[player];
    if (player === s.thief) {
      const opts = thiefMoves(s);
      let to: number;
      if (a?.type === "move" && opts.includes(a.to)) to = a.to;
      else if (a?.type === "stay" && opts.length === 0) to = from;
      else return { ok: false, reason: opts.length ? "となりの道を選んでね" : "うごけません" };
      const pos = s.pos.map((x, p) => (p === player ? to : x));
      const moves = s.moves + 1;
      const police = policeCells(s);
      let maybe = [...new Set(s.maybe.flatMap((i) => [...stepsOf(i), ...(thiefMovesFrom(i, police).length ? [] : [i])]))].filter(
        (i) => !police.includes(i),
      );
      let seen = s.seen;
      if (REVEAL.includes(moves)) {
        seen = { at: to, moves };
        maybe = [to];
      }
      return { ok: true, state: { ...s, pos, moves, seen, maybe, turn: nextSeat(s, player), last: { seat: player, from, to } } };
    }
    let to: number;
    if (a?.type === "move" && stepsOf(from).includes(a.to)) to = a.to;
    else if (a?.type === "stay") to = from;
    else return { ok: false, reason: "となりの道を選んでね" };
    const pos = s.pos.map((x, p) => (p === player ? to : x));
    const caught = to === s.pos[s.thief];
    const maybe = caught ? [to] : s.maybe.filter((i) => i !== to);
    return {
      ok: true,
      state: { ...s, pos, maybe, catcher: caught ? player : -1, seen: caught ? { at: to, moves: s.moves } : s.seen, turn: nextSeat(s, player), last: { seat: player, from, to } },
    };
  }),
  // けいさつには、ドロボウの場所と、ドロボウがどこからどこへうごいたかを隠す（見えた場所は seen でわかる）
  view: (s, seat) =>
    seat === s.thief
      ? s
      : {
          ...s,
          pos: s.pos.map((x, p) => (p === s.thief ? HIDDEN : x)),
          last: s.last && s.last.seat === s.thief ? { ...s.last, from: HIDDEN, to: HIDDEN } : s.last,
        },
  getResult: (s): GameResult | null => {
    if (!isOver(s)) return null;
    const police = policeOf(s);
    const details = [`ドロボウ：${labelOf(s.names, s.thief)}`, `けいさつ：${police.map((p) => labelOf(s.names, p)).join("・")}`];
    if (s.catcher >= 0) return { winner: null, winners: police, reason: `${labelOf(s.names, s.catcher)}がドロボウをつかまえた！`, details };
    return { winner: s.thief, reason: "ドロボウがにげきった！", details };
  },
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const from = s.pos[p];
    if (p === s.thief) {
      const opts = thiefMoves(s);
      if (!opts.length) return { type: "stay" };
      const police = policeCells(s);
      // けいさつから一番遠いところ（にげ道の多いところを少し好む）
      return {
        type: "move",
        to: pickBest(opts, (i) => Math.min(...police.map((c) => dist(c, i))) * 3 + stepsOf(i).filter((j) => !police.includes(j)).length + rand(), rand),
      };
    }
    if (stepsOf(from).includes(s.pos[s.thief]) && s.maybe.length === 1 && s.maybe[0] === s.pos[s.thief]) return { type: "move", to: s.pos[s.thief] };
    const others = policeOf(s)
      .filter((q) => q !== p)
      .map((q) => s.pos[q]);
    // いるかもしれないマスへ近づく。ほかのけいさつとは少しはなれる
    const score = (i: number) => {
      const ds = s.maybe.map((m) => dist(i, m));
      const near = Math.min(...ds);
      const avg = ds.reduce((a, b) => a + b, 0) / ds.length;
      const hit = s.maybe.includes(i) ? 1.5 : 0;
      const crowd = others.some((o) => dist(o, i) <= 1) ? 1 : 0;
      return -near * 2 - avg + hit - crowd + rand() * 0.5;
    };
    const best = pickBest([from, ...stepsOf(from)], score, rand);
    return best === from ? { type: "stay" } : { type: "move", to: best };
  },
});

/** ある場所からドロボウが行けるマス（けいさつのいるマスには入れない） */
function thiefMovesFrom(i: number, police: number[]) {
  return stepsOf(i).filter((j) => !police.includes(j));
}

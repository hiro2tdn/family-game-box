import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";

/**
 * 勢いレース：方眼のコースを、下のスタートから上のゴールへ。
 * 車は前の番の動き（いきおい）を覚えていて、毎回それを 縦・横1マスずつまで変えられる。
 * コースの外に出たら、止まってその場に戻る（車どうしはぶつからない）。ゴールの列に着いた人の勝ち（その周りは最後の席までやる）
 */
// コース（上がゴール F、下がスタート S。# はコースの外）
const MAP = [
  "###FFFFF###",
  "##.......##",
  "#....#....#",
  "#...###...#",
  "#..#####..#",
  "#..#####..#",
  "#...###...#",
  "##.......##",
  "###.....###",
  "####...####",
  "###.....###",
  "##...#...##",
  "#...###...#",
  "#..#####..#",
  "#..#####..#",
  "#...###...#",
  "##.......##",
  "###SSSSS###",
];
export const COLS = MAP[0].length;
export const ROWS = MAP.length;
export const cellAt = (x: number, y: number) => (y < 0 || y >= ROWS || x < 0 || x >= COLS ? "#" : MAP[y][x]);
export const onTrack = (x: number, y: number) => cellAt(x, y) !== "#";
/** 何周で終わるか（そのときはゴールに一番近い人の勝ち） */
export const MAX_ROUNDS = 30;

export interface Car {
  x: number;
  y: number;
  vx: number;
  vy: number;
}
export interface VectorState extends PartyBase {
  cars: Car[];
  turn: number;
  moves: number;
  /** ゴールに着いた席（着いた順）。着いた人が出ても、その周りは最後の席まで続ける */
  goals: number[];
  /** それぞれの車の通ったあと */
  trails: [number, number][][];
  crashed: number;
}
export type VectorAction = { type: "move"; ax: number; ay: number };

/** 横の位置を丸める。コースの真ん中から左右同じに丸める（右と左で通れるところが変わらないように） */
const MID_X = (COLS - 1) / 2;
const roundX = (x: number) => MID_X + Math.sign(x - MID_X) * Math.round(Math.abs(x - MID_X));
/** a から b へ動いたとき、とちゅうでコースの外を通るか（細かく見て確かめる） */
export function crosses(a: Car, bx: number, by: number): boolean {
  const n = Math.max(Math.abs(bx - a.x), Math.abs(by - a.y)) * 4;
  for (let k = 1; k <= n; k++) {
    const x = roundX(a.x + ((bx - a.x) * k) / n);
    const y = Math.round(a.y + ((by - a.y) * k) / n);
    if (!onTrack(x, y)) return true;
  }
  return false;
}
/** その加速で動いたときの行き先と、ぶつかるか */
export function tryMove(s: VectorState, seat: number, ax: number, ay: number) {
  const c = s.cars[seat];
  const vx = c.vx + ax;
  const vy = c.vy + ay;
  const x = c.x + vx;
  const y = c.y + vy;
  const blocked = crosses(c, x, y);
  return { x, y, vx, vy, crash: blocked, goal: !blocked && cellAt(x, y) === "F" };
}
export const ACCELS: [number, number][] = [-1, 0, 1].flatMap((ay) => [-1, 0, 1].map((ax) => [ax, ay] as [number, number]));
/** ゴールした人が出た周りを、最後の席までやり終えたら（先の番の人だけが有利にならないように）、または時間切れでおわり */
export const isOver = (s: VectorState) => (s.goals.length > 0 && s.moves % s.players === 0) || s.moves >= MAX_ROUNDS * s.players;

/** ゴールまでの、だいたいの近さ（コースをたどった歩数。CPU と、時間切れのときに使う） */
const DIST: number[][] = (() => {
  const d = MAP.map((row) => [...row].map(() => Infinity));
  const q: [number, number][] = [];
  MAP.forEach((row, y) => [...row].forEach((ch, x) => ch === "F" && (d[y][x] = 0, q.push([x, y]))));
  while (q.length) {
    const [x, y] = q.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (onTrack(nx, ny) && d[ny][nx] === Infinity) {
        d[ny][nx] = d[y][x] + 1;
        q.push([nx, ny]);
      }
    }
  }
  return d;
})();
export const distOf = (c: { x: number; y: number }) => DIST[c.y]?.[c.x] ?? 99;

export const rules = defineRules<VectorState, VectorAction, Record<string, never>>({
  id: "vector",
  name: "勢いレース",
  category: "board",
  description: "いきおいのついた車を、方眼のコースで走らせる。曲がり角でスピードを落とさないと、とび出してしまう",
  howToPlay: [
    "車は、前の番と同じだけ進もうとします（いきおい）。自分の番には、そのいきおいを 縦・横1マスずつまで変えられます。光っている9つの点から行き先を選んでね。",
    "コースの外に出ると、止まってしまいます（その場にとどまり、いきおいは0）。ほかの車とはぶつかりません。",
    `上のゴールの列に着いた人の勝ち。だれかが着いても、その周りの最後の人までは番が回ります。同じ周りに何人も着いたら、スピードの速い人の勝ち（同じなら引き分け）。${MAX_ROUNDS}周りで終わったときは、ゴールに一番近い人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    const starts = [4, 6, 3, 7];
    const cars = Array.from({ length: base.players }, (_, k) => ({ x: starts[k], y: ROWS - 1, vx: 0, vy: 0 }));
    return { ...base, cars, turn: 0, moves: 0, goals: [], trails: cars.map((c) => [[c.x, c.y]]), crashed: -1 };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "move" || ![-1, 0, 1].includes(a.ax) || ![-1, 0, 1].includes(a.ay)) return { ok: false, reason: "そこへは行けません" };
    const m = tryMove(s, player, a.ax, a.ay);
    const c = s.cars[player];
    const car = m.crash ? { x: c.x, y: c.y, vx: 0, vy: 0 } : { x: m.x, y: m.y, vx: m.vx, vy: m.vy };
    return {
      ok: true,
      state: {
        ...s,
        cars: s.cars.map((o, k) => (k === player ? car : o)),
        trails: s.trails.map((t, k) => (k === player && !m.crash ? [...t, [m.x, m.y] as [number, number]] : t)),
        turn: nextSeat(s, player),
        moves: s.moves + 1,
        goals: m.goal ? [...s.goals, player] : s.goals,
        crashed: m.crash ? player : -1,
      },
    };
  }),
  getResult: (s) => {
    if (!isOver(s)) return null;
    if (s.goals.length) {
      const speed = (k: number) => Math.hypot(s.cars[k].vx, s.cars[k].vy);
      const top = Math.max(...s.goals.map(speed));
      const ws = s.goals.filter((k) => speed(k) === top);
      const reason = s.goals.length === 1 ? `${labelOf(s.names, s.goals[0])}がゴール` : "同じ周りにゴール（スピードの速い人の勝ち）";
      return { winner: ws.length === 1 ? ws[0] : null, winners: ws, reason };
    }
    const best = Math.min(...s.cars.map(distOf));
    const ws = s.cars.map((c, k) => (distOf(c) === best ? k : -1)).filter((k) => k >= 0);
    return { winner: ws.length === 1 ? ws[0] : null, winners: ws, reason: "時間切れ（ゴールに一番近い人の勝ち）" };
  },
  // CPU：2手先まで見て、ぶつからずにゴールへ近づく動き
  cpuAction: (s, p, seed) => {
    const score = (st: VectorState, depth: number): number => {
      let best = -Infinity;
      for (const [ax, ay] of ACCELS) {
        const m = tryMove(st, p, ax, ay);
        if (m.goal) return 1000;
        if (m.crash) continue;
        const v = depth > 0 ? score({ ...st, cars: st.cars.map((o, k) => (k === p ? { x: m.x, y: m.y, vx: m.vx, vy: m.vy } : o)) }, depth - 1) : -distOf(m) * 3 + Math.hypot(m.vx, m.vy);
        best = Math.max(best, v);
      }
      return best === -Infinity ? -500 : best;
    };
    const [ax, ay] = pickBest(ACCELS, ([ax2, ay2]) => {
      const m = tryMove(s, p, ax2, ay2);
      if (m.goal) return 2000;
      if (m.crash) return -1000;
      return score({ ...s, cars: s.cars.map((o, k) => (k === p ? { x: m.x, y: m.y, vx: m.vx, vy: m.vy } : o)) }, 1);
    }, seededRandom(seed));
    return { type: "move", ax, ay };
  },
});

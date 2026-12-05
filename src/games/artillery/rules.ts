import { pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * ゆきがっせん：丘の上から、雪玉を投げ合う。向き・角度・強さをえらんで投げる。風もある。
 * 当たったら（近くに落ちたら）ハートが1つへる。ハートがなくなった人はおしまい。最後までのこった人の勝ち
 */
export const W = 100;
export const HEARTS = 3;
export const ANGLES = [20, 35, 50, 65];
export const POWERS = [1, 2, 3, 4, 5, 6];
export const HIT = 5;
/** 何まわりでおわるか（そのときはハートの多い人の勝ち） */
export const MAX_ROUNDS = 10;

export interface ArtilleryState extends PartyBase {
  seed: number;
  ground: number[];
  x: number[];
  hearts: number[];
  turn: number;
  /** 番の数（ハートのない人の番も数える） */
  throws: number;
  wind: number;
  last: { by: number; path: [number, number][]; hit: number[] } | null;
}
export type ArtilleryAction = { type: "throw"; dir: 1 | -1; angle: number; power: number };

export const groundAt = (s: { ground: number[] }, x: number) => {
  const i = Math.max(0, Math.min(W, x));
  const a = Math.floor(i);
  const b = Math.min(W, a + 1);
  return s.ground[a] + (s.ground[b] - s.ground[a]) * (i - a);
};
const windOf = (seed: number, n: number) => Math.round((seededRandom(mixSeed(seed, n + 1))() * 2 - 1) * 8);

/** 雪玉の通り道（落ちたところまで）。決定的 */
export function flight(s: ArtilleryState, seat: number, a: ArtilleryAction): [number, number][] {
  const rad = (a.angle * Math.PI) / 180;
  const v = 16 + a.power * 7;
  let x = s.x[seat];
  let y = groundAt(s, x) + 3;
  let vx = Math.cos(rad) * v * a.dir;
  let vy = Math.sin(rad) * v;
  const path: [number, number][] = [[x, y]];
  for (let k = 0; k < 2000; k++) {
    const dt = 0.02;
    vx += s.wind * dt;
    vy -= 40 * dt;
    x += vx * dt;
    y += vy * dt;
    if (k % 3 === 0) path.push([x, y]);
    if (x < -5 || x > W + 5) break;
    if (y <= groundAt(s, x)) {
      path.push([x, groundAt(s, x)]);
      break;
    }
  }
  return path.map(([px, py]) => [Math.round(px * 10) / 10, Math.round(py * 10) / 10]);
}
export const aliveSeats = (s: ArtilleryState) => s.hearts.map((h, i) => (h > 0 ? i : -1)).filter((i) => i >= 0);
export const isOver = (s: ArtilleryState) => aliveSeats(s).length <= 1 || s.throws >= MAX_ROUNDS * s.players;

export const rules = defineRules<ArtilleryState, ArtilleryAction, Record<string, never>>({
  id: "artillery",
  name: "ゆきがっせん",
  category: "board",
  description: "向き・角度・強さをえらんで雪玉を投げ合う。風に気をつけて。最後までのこった人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番には、投げる向き（左・右）と角度と強さをえらんで、雪玉を投げます。風（上に出ます）で雪玉が流されます。",
    `だれかの近くに落ちると、その人のハートが1つへります（自分の近くでも）。ハートは${HEARTS}つ。なくなったらおしまい。`,
    `最後までのこった人の勝ち。${MAX_ROUNDS}まわりでおわったときは、ハートの多い人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const rand = seededRandom(seed);
    const p1 = rand() * 6;
    const p2 = rand() * 6;
    const ground = Array.from({ length: W + 1 }, (_, i) => Math.round((18 + Math.sin(i / 9 + p1) * 7 + Math.sin(i / 4.3 + p2) * 3) * 10) / 10);
    const n = base.players;
    const spots = Array.from({ length: n }, (_, k) => Math.round(8 + ((W - 16) * k) / (n - 1)));
    // 席の順にとなりどうしにならないよう、ひとつおきにならべる
    const order = n === 4 ? [0, 2, 1, 3] : n === 3 ? [0, 2, 1] : [0, 1];
    return { ...base, seed, ground, x: order.map((o) => spots[o]), hearts: Array(n).fill(HEARTS), turn: 0, throws: 0, wind: windOf(seed, 0), last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "throw" || (a.dir !== 1 && a.dir !== -1) || !ANGLES.includes(a.angle) || !POWERS.includes(a.power)) return { ok: false, reason: "その投げ方はできません" };
    const path = flight(s, player, a);
    const [lx, ly] = path[path.length - 1];
    const hit = aliveSeats(s).filter((k) => Math.abs(s.x[k] - lx) <= HIT && Math.abs(groundAt(s, s.x[k]) - ly) <= HIT);
    const hearts = s.hearts.map((h, k) => (hit.includes(k) ? h - 1 : h));
    // 次の番：ハートののこっている人。とばした人の番も数える
    let t = player;
    let throws = s.throws;
    for (let k = 0; k < s.players; k++) {
      t = nextSeat(s, t);
      throws++;
      if (hearts[t] > 0) break;
    }
    return { ok: true, state: { ...s, hearts, throws, turn: t, wind: windOf(s.seed, throws), last: { by: player, path, hit } } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(s.hearts, (i) => labelOf(s.names, i), "こ", aliveSeats(s).length <= 1 ? "最後までのこった" : "ハートののこり") : null),
  // CPU：ためしに投げてみて、いちばん近くのほかの人のそばに落ちる投げ方。ときどき強さが1ずれる
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const all: ArtilleryAction[] = [];
    for (const dir of [1, -1] as const) for (const angle of ANGLES) for (const power of POWERS) all.push({ type: "throw", dir, angle, power });
    const targets = aliveSeats(s).filter((k) => k !== p);
    const best = pickBest(all, (a) => {
      const path = flight(s, p, a);
      const lx = path[path.length - 1][0];
      const self = Math.abs(lx - s.x[p]) <= HIT ? 50 : 0;
      return -Math.min(...targets.map((k) => Math.abs(s.x[k] - lx))) - self;
    }, rand);
    if (rand() < 0.45) return { ...best, power: Math.max(1, Math.min(6, best.power + (rand() < 0.5 ? -1 : 1))) };
    return best;
  },
});

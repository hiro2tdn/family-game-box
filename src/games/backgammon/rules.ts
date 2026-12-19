import { DUO_HOWTO, duoBase, duoRules, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { diceRoll, mixSeed, seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";
import { hideSeed } from "../../platform/kit/hide";

/**
 * バックギャモン（2人・世界の遊び）：15個ずつのコマを、サイコロ2つの目で自分のゴール側へ進め、全部ゴールから出したら勝ち。
 * points[i] が正なら席0のコマ、負なら席1のコマの数。席0は 23→0 へ進み、0〜5 が自分の陣地。席1は 0→23 へ進み、18〜23 が陣地。
 * 相手のコマが1つだけの点に止まると、そのコマをバー（真ん中）へ送る。バーのコマは、先に相手の陣地から入れ直す。
 * ぞろ目は4回動ける。できるだけ多くの目を使わないといけない（1つしか使えないなら大きい目）
 */
export const BAR = 24;
export const OFF = -1;
export const CHECKERS = 15;

export interface BgState extends DuoBase {
  points: number[];
  bar: [number, number];
  off: [number, number];
  turn: number;
  /** 何回目の番か（サイコロの目はシードとこれで決まる） */
  turnNo: number;
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 振った目（ぞろ目は4つ） */
  rolled: number[];
  /** まだ使っていない目 */
  dice: number[];
  moves: number;
  over: boolean;
  winner: number | null;
  /** 前の操作・動けずに飛ばした番 */
  last: { seat: number; from: number; to: number; hit: boolean } | null;
  skipped: { seat: number; rolled: number[] } | null;
}
export type BgAction = { type: "move"; from: number; die: number };

const dir = (seat: number) => (seat === 0 ? -1 : 1);
const own = (v: number, seat: number) => (seat === 0 ? v > 0 : v < 0);
const count = (v: number) => Math.abs(v);
/** 席から見た「ゴールまでの距離」（1〜24）。バーは25 */
export const distOf = (seat: number, point: number) => (point === BAR ? 25 : seat === 0 ? point + 1 : 24 - point);
export const entryOf = (seat: number, die: number) => (seat === 0 ? 24 - die : die - 1);

export function rollFor(seed: number, turnNo: number): number[] {
  const [a, b] = diceRoll(mixSeed(seed, 1000 + turnNo), 2);
  return a === b ? [a, a, a, a] : [a, b];
}

const allHome = (s: Pick<BgState, "points" | "bar">, seat: number) =>
  s.bar[seat] === 0 && s.points.every((v, i) => !own(v, seat) || distOf(seat, i) <= 6);

/** 1つの目で動かしたときの行き先（動けなければ null） */
export function targetOf(s: Pick<BgState, "points" | "bar">, seat: number, from: number, die: number): number | null {
  if (s.bar[seat] > 0 && from !== BAR) return null;
  if (from === BAR) {
    if (s.bar[seat] === 0) return null;
    const to = entryOf(seat, die);
    return own(s.points[to], 1 - seat) && count(s.points[to]) >= 2 ? null : to;
  }
  if (!own(s.points[from], seat)) return null;
  const to = from + dir(seat) * die;
  if (to < 0 || to > 23) {
    if (!allHome(s, seat)) return null;
    const d = distOf(seat, from);
    if (d === die) return OFF;
    // 大きい目で出せるのは、もっと遠くにコマがないときだけ
    const farther = s.points.some((v, i) => own(v, seat) && distOf(seat, i) > d);
    return farther ? null : OFF;
  }
  return own(s.points[to], 1 - seat) && count(s.points[to]) >= 2 ? null : to;
}

/** コマを1つ動かした盤（番や目はそのまま） */
export function moveChecker(s: BgState, seat: number, from: number, die: number): { s: BgState; to: number; hit: boolean } {
  const to = targetOf(s, seat, from, die)!;
  const points = [...s.points];
  const bar: [number, number] = [...s.bar];
  const off: [number, number] = [...s.off];
  const one = seat === 0 ? 1 : -1;
  if (from === BAR) bar[seat]--;
  else points[from] -= one;
  let hit = false;
  if (to === OFF) off[seat]++;
  else {
    if (own(points[to], 1 - seat) && count(points[to]) === 1) {
      points[to] = 0;
      bar[1 - seat]++;
      hit = true;
    }
    points[to] += one;
  }
  const at = s.dice.indexOf(die);
  return { s: { ...s, points, bar, off, dice: s.dice.filter((_, k) => k !== at) }, to, hit };
}

const singleMoves = (s: BgState, seat: number): BgAction[] => {
  const out: BgAction[] = [];
  for (const die of [...new Set(s.dice)]) {
    const froms = s.bar[seat] > 0 ? [BAR] : s.points.flatMap((v, i) => (own(v, seat) ? [i] : []));
    for (const from of froms) if (targetOf(s, seat, from, die) !== null) out.push({ type: "move", from, die });
  }
  return out;
};

/** この番で使える目の一番多い数 */
function maxUse(s: BgState, seat: number): number {
  if (s.dice.length === 0) return 0;
  let best = 0;
  for (const m of singleMoves(s, seat)) {
    best = Math.max(best, 1 + maxUse(moveChecker(s, seat, m.from, m.die).s, seat));
    if (best === s.dice.length) break;
  }
  return best;
}

/** 今動かせる手（できるだけ多くの目を使う決まりに合うものだけ） */
export function legalMoves(s: BgState): BgAction[] {
  if (s.over) return [];
  const seat = s.turn;
  const singles = singleMoves(s, seat);
  if (!singles.length) return [];
  const most = maxUse(s, seat);
  let ok = singles.filter((m) => 1 + maxUse(moveChecker(s, seat, m.from, m.die).s, seat) === most);
  if (most === 1 && s.dice.length === 2 && s.dice[0] !== s.dice[1]) {
    const big = Math.max(...s.dice);
    if (ok.some((m) => m.die === big)) ok = ok.filter((m) => m.die === big);
  }
  return ok;
}

/** 次の番へ（動けない番は飛ばす） */
function nextTurn(s: BgState): BgState {
  let st: BgState = { ...s, turn: 1 - s.turn, turnNo: s.turnNo + 1, skipped: null };
  for (let k = 0; k < 4; k++) {
    const rolled = rollFor(st.seed, st.turnNo);
    st = { ...st, rolled, dice: rolled };
    if (legalMoves(st).length) return st;
    st = { ...st, turn: 1 - st.turn, turnNo: st.turnNo + 1, skipped: { seat: st.turn, rolled } };
  }
  return st;
}

export function play(s: BgState, a: BgAction): BgState {
  const seat = s.turn;
  const r = moveChecker(s, seat, a.from, a.die);
  const st: BgState = { ...r.s, moves: s.moves + 1, last: { seat, from: a.from, to: r.to, hit: r.hit }, skipped: null };
  if (st.off[seat] >= CHECKERS) return { ...st, over: true, winner: seat, turn: -1, dice: [] };
  if (st.dice.length && legalMoves(st).length) return st;
  return nextTurn(st);
}

export const pipsOf = (s: BgState, seat: number) => s.bar[seat] * 25 + s.points.reduce((a, v, i) => a + (own(v, seat) ? count(v) * distOf(seat, i) : 0), 0);

export const rules = defineRules<BgState, BgAction, Record<string, never>>({
  id: "backgammon",
  name: "バックギャモン",
  ...duoRules(),
  category: "world",
  description: "サイコロの目でコマを進め、全部ゴールから出したら勝ち。1つだけのコマは相手に飛ばされる",
  howToPlay: [
    "15個ずつのコマを、サイコロ2つの目の数だけ進めます（目ごとに別のコマでも、同じコマでも）。ぞろ目なら4回動けます。",
    "相手のコマが2つ以上ある点には止まれません。相手のコマが1つだけの点に止まると、そのコマをバー（真ん中）へ送ります。",
    "バーにコマがあるときは、先にそれを相手の陣地から入れ直します。",
    "全部のコマが自分の陣地（ゴール手前の6つの点）に入ったら、ゴールの外へ出せます。全部出したら勝ち。",
    "使える目はできるだけ全部使います（1つしか使えないなら大きい目）。動かせないときは番を飛ばします。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, _players, names) => {
    const points = Array(24).fill(0);
    points[23] = 2;
    points[12] = 5;
    points[7] = 3;
    points[5] = 5;
    points[0] = -2;
    points[11] = -5;
    points[16] = -3;
    points[18] = -5;
    // 最初は、目が同じでない振りが出るまで振って、大きいほうが先（その2つの目で始める）
    let k = 0;
    let [a, b] = diceRoll(mixSeed(seed, 500), 2);
    while (a === b) {
      k++;
      [a, b] = diceRoll(mixSeed(seed, 500 + k), 2);
    }
    const first = a > b ? 0 : 1;
    const base: BgState = {
      ...duoBase(names),
      points,
      bar: [0, 0],
      off: [0, 0],
      turn: first,
      turnNo: 0,
      seed,
      rolled: [a, b],
      dice: [a, b],
      moves: 0,
      over: false,
      winner: null,
      last: null,
      skipped: null,
    };
    return base;
  },
  ...turnRules((s) => s.over, (s, a) => {
    if (a?.type !== "move" || !legalMoves(s).some((m) => m.from === a.from && m.die === a.die)) return { ok: false, reason: "そのコマはその目では動かせません" };
    return { ok: true, state: play(s, a) };
  }),
  view: hideSeed,
  getResult: (s) => {
    if (!s.over || s.winner === null) return null;
    const loser = 1 - s.winner;
    const kind = s.off[loser] === 0 ? (s.bar[loser] > 0 || s.points.some((v, i) => own(v, loser) && distOf(s.winner!, i) <= 6) ? "バックギャモン勝ち" : "ギャモン勝ち") : "全部ゴール";
    return { winner: s.winner, reason: kind, details: [0, 1].map((p) => `${labelOf(s.names, p)}　ゴール ${s.off[p]}個`) };
  },
  // CPU：この番で動かせる並びを全部ためし、残りの距離・1つだけのコマの危なさ・作った点で比べる（強さで雑さが変わる）
  cpuAction: (s, me, seed, level = 1) => {
    const rand = seededRandom(seed);
    const ends: { first: BgAction; st: BgState }[] = [];
    const walk = (st: BgState, first: BgAction | null, depth: number) => {
      const ms = st.turn === me && !st.over && st.dice.length && depth < 4 ? legalMoves(st) : [];
      if (!ms.length || st.turn !== me) {
        if (first) ends.push({ first, st });
        return;
      }
      for (const m of ms) {
        const r = moveChecker(st, me, m.from, m.die);
        const next: BgState = { ...r.s, last: null };
        const done = next.off[me] >= CHECKERS;
        walk(done ? { ...next, over: true } : next, first ?? m, depth + 1);
        if (ends.length > 4000) return;
      }
    };
    walk(s, null, 0);
    const them = 1 - me;
    const score = (st: BgState) => {
      if (st.off[me] >= CHECKERS) return 1e6;
      let v = (pipsOf(st, them) - pipsOf(st, me)) * 1 + st.bar[them] * 14 + st.off[me] * 3;
      const theirs = st.points.flatMap((x, i) => (own(x, them) ? [i] : []));
      st.points.forEach((x, i) => {
        if (!own(x, me)) return;
        if (count(x) >= 2) v += distOf(me, i) <= 6 ? 4 : 2;
        if (count(x) === 1) {
          // 後ろに相手のコマがある（当たりそうな）1つだけのコマ
          const shots = theirs.filter((t) => (me === 0 ? t < i : t > i) && Math.abs(t - i) <= 12).length + (st.bar[them] > 0 ? 2 : 0);
          v -= (level === 0 ? 1 : 3) * Math.min(shots, 4) * (1 + (24 - distOf(me, i)) / 24);
        }
      });
      return v;
    };
    if (!ends.length) return legalMoves(s)[0];
    const noise = [25, 4, 0.5][level] ?? 4;
    let best = ends[0];
    let bestV = -Infinity;
    for (const e of ends) {
      const v = score(e.st) + rand() * noise;
      if (v > bestV) {
        bestV = v;
        best = e;
      }
    }
    return best.first;
  },
});

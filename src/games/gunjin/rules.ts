import { DUO_HOWTO, duoBase, duoRules, other, slips, type DuoBase } from "../../platform/kit/duo";
import { pick, pickBest } from "../../platform/kit/cpu";
import { labelOf } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { defineRules, type GameResult } from "../../platform/types";
import { HIDDEN } from "../../platform/kit/hide";

/**
 * 軍人将棋：自分の駒は自分にしか見えない。駒がぶつかったら、審判（ゲーム）が強さをくらべて負けた駒を取りのぞく。
 * 大将〜少佐の駒で相手の司令部に入るか、相手が動かせる駒をなくしたら勝ち
 */
export const COLS = 6;
export const ROWS = 8;
/** 駒の種類 */
export const KINDS = ["大将", "中将", "少将", "大佐", "中佐", "少佐", "大尉", "中尉", "少尉", "飛行機", "タンク", "騎兵", "工兵", "スパイ", "地雷", "軍旗"] as const;
export const K = { taisho: 0, shosa: 5, plane: 9, tank: 10, cavalry: 11, engineer: 12, spy: 13, mine: 14, flag: 15 };
/** はじめの23枚 */
export const SET = [0, 1, 2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 12, 12, 13, 14, 14, 15];
/** 引き分けにする手数 */
export const MAX_MOVES = 300;

/** 司令部（2マスで1つ。左のマスを使い、右のマスはふさぐ） */
export const hqOf = (seat: number) => (seat === 0 ? (ROWS - 1) * COLS + 2 : 2);
export const isBlocked = (i: number) => i === hqOf(0) + 1 || i === hqOf(1) + 1;
/** 席の陣地のマス（司令部の右のマスはのぞく） */
export const campOf = (seat: number) =>
  Array.from({ length: COLS * ROWS }, (_, i) => i).filter((i) => !isBlocked(i) && (seat === 0 ? Math.floor(i / COLS) >= ROWS / 2 : Math.floor(i / COLS) < ROWS / 2));

export interface Piece {
  seat: number;
  kind: number;
}
export interface GunjinState extends DuoBase {
  cells: (Piece | null)[];
  /** 並べている（両方「並べ終わった」で始まる） */
  setup: boolean;
  ready: boolean[];
  turn: number;
  moves: number;
  winner: number | null;
  over: boolean;
  reason: string;
  last: { seat: number; from: number; to: number; battle: "win" | "lose" | "both" | null; att: number; def: number | null } | null;
}
export type GunjinAction = { type: "swap"; a: number; b: number } | { type: "ready" } | { type: "move"; from: number; to: number };

const rc = (i: number) => [Math.floor(i / COLS), i % COLS] as const;
const at = (r: number, c: number) => (r < 0 || r >= ROWS || c < 0 || c >= COLS ? -1 : r * COLS + c);
/** 司令部の右のマスは左のマスとして扱う */
const norm = (i: number) => (isBlocked(i) ? i - 1 : i);
const forward = (seat: number) => (seat === 0 ? -1 : 1);
/** 突入口（2つの陣地のさかいの川を渡れる列）。飛行機のほかは、ここからしか川を渡れない */
export const GATES = [1, COLS - 2];
/** r 行から r2 行へ、c 列で川を渡れるか（渡らないなら true） */
const crossable = (r: number, r2: number, c: number) => (r < ROWS / 2) === (r2 < ROWS / 2) || GATES.includes(c);

/** 将官（大将・中将・少将） */
const isGeneral = (k: number) => k <= 2;
/** 佐官・尉官（大佐〜少尉） */
const isOfficer = (k: number) => k <= 8;

/**
 * 種類のちがう駒 x が y に勝つか（地雷・軍旗・スパイが攻める場合はのぞく）。
 * 大将〜少尉は上の位が勝つ。飛行機は将官にだけ負ける。タンクは佐官・尉官・騎兵・スパイに勝ち、将官・飛行機・工兵に負ける。
 * 騎兵は工兵とスパイにだけ勝つ。工兵はタンクとスパイにだけ勝つ。スパイは（守るときは）だれにも負ける
 */
function beats(x: number, y: number): boolean {
  if (y === K.spy) return true;
  if (x === K.spy) return false;
  if (isOfficer(x) && isOfficer(y)) return x < y;
  if (x === K.plane) return !isGeneral(y);
  if (y === K.plane) return isGeneral(x);
  if (x === K.tank) return !isGeneral(y) && y !== K.engineer;
  if (y === K.tank) return isGeneral(x) || x === K.engineer;
  // ここからは 大将〜少尉・騎兵・工兵 のくらべ合い（騎兵は工兵に勝ち、少尉以上に負ける）
  if (x === K.cavalry) return y === K.engineer;
  if (y === K.cavalry) return x !== K.engineer;
  if (x === K.engineer) return false;
  return true;
}

/** 攻めた駒 a と守る駒 d の勝負（behind は軍旗のうしろの味方の駒） */
export function battle(a: number, d: number, behind: number | null): "win" | "lose" | "both" {
  if (d === K.flag) return behind === null ? "win" : battle(a, behind, null);
  if (d === K.mine) return a === K.plane || a === K.engineer ? "win" : "lose";
  if (a === d) return "both";
  if (a === K.spy) return d === K.taisho ? "win" : "lose";
  return beats(a, d) ? "win" : "lose";
}

/** 軍旗のうしろ（自分の陣地の奥側）の味方の駒 */
function behindOf(s: GunjinState, i: number): number | null {
  const p = s.cells[i];
  if (!p) return null;
  const [r, c] = rc(i);
  const j = at(r - forward(p.seat), c);
  const q = j >= 0 ? s.cells[norm(j)] : null;
  return q && q.seat === p.seat && q.kind !== K.flag ? q.kind : null;
}

/** その駒の行き先 */
export function targetsOf(s: GunjinState, from: number): number[] {
  const p = s.cells[from];
  if (!p || p.kind === K.mine || p.kind === K.flag) return [];
  const out = new Set<number>();
  const starts = from === hqOf(0) || from === hqOf(1) ? [from, from + 1] : [from];
  const step = (r: number, c: number, dr: number, dc: number, far: number, jump: boolean) => {
    for (let k = 1; k <= far; k++) {
      const j = at(r + dr * k, c + dc * k);
      if (j < 0) return;
      // 川：飛行機のほかは、突入口の列でしか渡れない
      if (!jump && !crossable(r + dr * (k - 1), r + dr * k, c)) return;
      const n = norm(j);
      if (n === from) continue;
      const q = s.cells[n];
      if (q && q.seat === p.seat) {
        if (jump) continue;
        return;
      }
      out.add(n);
      if (q && !jump) return;
    }
  };
  for (const f of starts) {
    const [r, c] = rc(f);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const far =
        p.kind === K.engineer ? ROWS : p.kind === K.plane && dc === 0 ? ROWS : (p.kind === K.tank || p.kind === K.cavalry) && dr === forward(p.seat) ? 2 : 1;
      step(r, c, dr, dc, far, p.kind === K.plane && dc === 0);
    }
  }
  return [...out];
}
export const movesOf = (s: GunjinState, seat: number) => s.cells.flatMap((p, i) => (p && p.seat === seat ? targetsOf(s, i).map((to) => ({ from: i, to })) : []));

/** はじめの並び（軍旗はうしろの2列、地雷は前の列以外） */
export function arrange(seat: number, rand: () => number): (Piece | null)[] {
  const camp = campOf(seat);
  const backRows = camp.filter((i) => Math.abs(Math.floor(i / COLS) - (seat === 0 ? ROWS : -1)) <= 2);
  const cells: (Piece | null)[] = Array(COLS * ROWS).fill(null);
  const flagAt = pick(backRows, rand);
  cells[flagAt] = { seat, kind: K.flag };
  const rest = shuffled(camp.filter((i) => i !== flagAt), rand);
  SET.filter((k) => k !== K.flag).forEach((k, n) => (cells[rest[n]] = { seat, kind: k }));
  return cells;
}

function finish(s: GunjinState, winner: number | null, reason: string): GunjinState {
  return { ...s, winner, over: true, reason };
}

export const rules = defineRules<GunjinState, GunjinAction, Record<string, never>>({
  id: "gunjin",
  name: "軍人将棋",
  ...duoRules(),
  category: "classic",
  description: "相手の駒は見えない。ぶつかったら審判が強さをくらべる。相手の司令部に入ったら勝ち",
  howToPlay: [
    "はじめに自分の駒を並べます（2つの駒を続けてタッチすると入れかわります）。両方が「並べ終わった」を押したら始まります。",
    "相手の駒は、何の駒か見えません。自分の番に駒を1つ動かします。相手の駒のマスに入るとぶつかり、審判が強さをくらべて負けた駒を取りのぞきます（同じ駒なら両方）。",
    "強さ：大将＞中将＞少将＞大佐＞中佐＞少佐＞大尉＞中尉＞少尉＞騎兵＞工兵＞スパイ。飛行機は将官（大将・中将・少将）にだけ負けます。タンクは将官・飛行機・工兵に負け、ほかには勝ちます。スパイは大将にだけ、自分から攻めれば勝てます。",
    "地雷は動けず、ぶつかった駒が負けます（飛行機と工兵は地雷に勝ちます）。軍旗は動けず、すぐうしろの味方の駒と同じ強さになります。",
    "動きは前後左右に1マス。タンクと騎兵は前に2マスまで、工兵はまっすぐ何マスでも、飛行機は縦に何マスでも（駒を飛びこえて）進めます。",
    "まん中の川は、橋のかかった2つの突入口からしか渡れません（飛行機はどこでも飛びこえられます）。",
    `大将〜少佐の駒で相手の司令部に入るか、相手の動かせる駒がなくなったら勝ち。${MAX_MOVES}手で決まらなければ引き分け。`,
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, _players, names) => {
    const a = arrange(0, seededRandom(seed));
    const b = arrange(1, seededRandom(seed + 1));
    return {
      ...duoBase(names),
      cells: a.map((p, i) => p ?? b[i]),
      setup: true,
      ready: [false, false],
      turn: 0,
      moves: 0,
      winner: null,
      over: false,
      reason: "",
      last: null,
    };
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.setup) {
      if (s.ready[player]) return { ok: false, reason: "相手を待っています" };
      if (a?.type === "ready") {
        const ready = s.ready.map((r, i) => r || i === player);
        return { ok: true, state: { ...s, ready, setup: !ready.every(Boolean) } };
      }
      if (a?.type !== "swap") return { ok: false, reason: "駒を並べてね" };
      const camp = campOf(player);
      if (!camp.includes(a.a) || !camp.includes(a.b) || a.a === a.b) return { ok: false, reason: "自分の陣地の駒どうしを入れかえてね" };
      const cells = [...s.cells];
      [cells[a.a], cells[a.b]] = [cells[a.b], cells[a.a]];
      return { ok: true, state: { ...s, cells } };
    }
    if (player !== s.turn) return { ok: false, reason: "まだ番ではありません" };
    if (a?.type !== "move" || s.cells[a.from]?.seat !== player || !targetsOf(s, a.from).includes(a.to)) return { ok: false, reason: "そこへは動かせません" };
    const me = s.cells[a.from] as Piece;
    const them = s.cells[a.to];
    const cells = [...s.cells];
    cells[a.from] = null;
    let result: "win" | "lose" | "both" | null = null;
    if (!them) cells[a.to] = me;
    else {
      result = battle(me.kind, them.kind, them.kind === K.flag ? behindOf(s, a.to) : null);
      cells[a.to] = result === "win" ? me : result === "lose" ? them : null;
    }
    const next: GunjinState = { ...s, cells, moves: s.moves + 1, turn: other(player), last: { seat: player, from: a.from, to: a.to, battle: result, att: me.kind, def: them?.kind ?? null } };
    if (cells[a.to] === me && a.to === hqOf(other(player)) && me.kind <= K.shosa) return { ok: true, state: finish(next, player, "相手の司令部に入りました") };
    if (!movesOf(next, other(player)).length) return { ok: true, state: finish(next, player, "相手の動かせる駒がなくなりました") };
    if (!movesOf(next, player).length) return { ok: true, state: finish(next, other(player), "動かせる駒がなくなりました") };
    if (next.moves >= MAX_MOVES) return { ok: true, state: finish(next, null, `${MAX_MOVES}手になりました`) };
    return { ok: true, state: next };
  },
  // 相手の駒の種類は隠す（どこにあるかはわかる）。ぶつかったとき、相手の駒の種類も隠す（審判は勝ち負けだけ言う）
  view: (s, seat) => ({
    ...s,
    cells: s.cells.map((p) => (p && p.seat !== seat ? { ...p, kind: HIDDEN } : p)),
    last: s.last && { ...s.last, att: s.last.seat === seat ? s.last.att : HIDDEN, def: s.last.def === null || s.last.seat !== seat ? s.last.def : HIDDEN },
  }),
  getTurn: (s) => (s.over || s.setup ? -1 : s.turn),
  getActors: (s) => (s.over ? [] : s.setup ? [0, 1].filter((i) => !s.ready[i]) : [s.turn]),
  getResult: (s): GameResult | null =>
    s.over ? { winner: s.winner, reason: s.winner === null ? s.reason : `${labelOf(s.names, s.winner)}の勝ち。${s.reason}` } : null,
  // CPU：弱いとでたらめ。ふつうは前に進み、ときどきぶつかる。強いと（審判のように）勝てる相手だけをねらう
  cpuAction: (s, p, seed, level = 1) => {
    if (s.setup) return { type: "ready" };
    const rand = seededRandom(seed);
    const moves = movesOf(s, p);
    if (slips(level, rand)) return { type: "move", ...pick(moves, rand) };
    const hq = hqOf(other(p));
    const [hr, hc] = rc(hq);
    const best = pickBest(
      moves,
      ({ from, to }) => {
        const me = s.cells[from] as Piece;
        const them = s.cells[to];
        const [r, c] = rc(to);
        const [fr, fc] = rc(from);
        let v = (Math.abs(fr - hr) + Math.abs(fc - hc) - Math.abs(r - hr) - Math.abs(c - hc)) * (me.kind <= K.shosa ? 1 : 0.6);
        if (to === hq && me.kind <= K.shosa) v += 1000;
        if (them) {
          if (level >= 2) {
            const b = battle(me.kind, them.kind, them.kind === K.flag ? behindOf(s, to) : null);
            v += b === "win" ? 30 + (them.kind <= K.shosa ? 20 : 0) : b === "both" ? 2 : -40;
          } else v += me.kind >= K.plane && me.kind <= K.engineer ? 6 : -3;
        }
        if (me.kind === K.taisho) v -= 1;
        return v + rand() * 2;
      },
      rand,
    );
    return { type: "move", ...best };
  },
});

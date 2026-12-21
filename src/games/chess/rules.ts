import { DUO_HOWTO, duoBase, duoRules, other, levelSearch, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { gridOf } from "../../platform/kit/grid";

/**
 * チェス：8×8 の盤。席0 が先（下から上へ）、席1 は上から下へ進む。
 * キャスリング・アンパッサンあり。一番奥に着いたポーンは、クイーン・ルーク・ビショップ・ナイトのどれかになる（選ぶ）。
 * 相手のキングをチェックメイトしたら勝ち。ステイルメイト・詰ませられないコマだけ・50手ルール・同じ並びの3回目は引き分け
 */
export const N = 8;
/** 50手ルール：おたがい50手ずつ（2人合わせて100手）、ポーンが動かずコマも取られなかったら引き分け */
export const QUIET_LIMIT = 100;
/** 同じ並び（同じ人の番で）がこの回数になったら引き分け */
export const REPEAT_LIMIT = 3;
/** ポーンがなれるコマ */
export const PROMOTE_KINDS = ["Q", "R", "B", "N"] as const;
export type PromoteKind = (typeof PROMOTE_KINDS)[number];

export type Kind = "K" | "Q" | "R" | "B" | "N" | "P";
export type Piece = { seat: number; kind: Kind } | null;
export const KIND_NAMES: Record<Kind, string> = { K: "キング", Q: "クイーン", R: "ルーク", B: "ビショップ", N: "ナイト", P: "ポーン" };
/** コマの点（画面で、残ったコマの多さとして見せる。CPU の考え方にも使う） */
export const POINTS: Record<Kind, number> = { K: 0, Q: 9, R: 5, B: 3, N: 3, P: 1 };

export type End = "mate" | "stalemate" | "material" | "fifty" | "repeat";
export interface ChessState extends DuoBase {
  board: Piece[];
  turn: number;
  /** キャスリングできるか：[席][0=キング側, 1=クイーン側] */
  castle: [boolean, boolean][];
  /** アンパッサンで取れるマス（なければ -1） */
  ep: number;
  moves: number;
  /** 最後にポーンが動くかコマが取られてからの手数（50手ルール） */
  quiet: number;
  /** その間の並び（同じ並びの3回目を見つける） */
  seen: string[];
  last: { from: number; to: number; took: Kind | null } | null;
  /** 今の番の人がチェックされているか */
  check: boolean;
  winner: number | null;
  end: End | null;
}
export type ChessAction = { type: "move"; from: number; to: number; promote?: PromoteKind };

const { rc, at, inside } = gridOf(N);
const forward = (seat: number) => (seat === 0 ? -1 : 1);
const homeRow = (seat: number) => (seat === 0 ? N - 1 : 0);

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ROOK = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const BISHOP = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

/** マス sq が席 by のコマにねらわれているか */
export function attacked(board: Piece[], sq: number, by: number): boolean {
  const [r, c] = rc(sq);
  const is = (rr: number, cc: number, kinds: string) => {
    if (!inside(rr, cc)) return false;
    const p = board[at(rr, cc)];
    return !!p && p.seat === by && kinds.includes(p.kind);
  };
  // ポーン（by の席のポーンは forward(by) へ進むので、sq の逆側にいる）
  const pr = r - forward(by);
  if (is(pr, c - 1, "P") || is(pr, c + 1, "P")) return true;
  for (const [dr, dc] of KNIGHT) if (is(r + dr, c + dc, "N")) return true;
  for (const [dr, dc] of KING) if (is(r + dr, c + dc, "K")) return true;
  const ray = (dirs: number[][], kinds: string) => {
    for (const [dr, dc] of dirs) {
      let rr = r + dr;
      let cc = c + dc;
      while (inside(rr, cc)) {
        const p = board[at(rr, cc)];
        if (p) {
          if (p.seat === by && kinds.includes(p.kind)) return true;
          break;
        }
        rr += dr;
        cc += dc;
      }
    }
    return false;
  };
  return ray(ROOK, "RQ") || ray(BISHOP, "BQ");
}

const kingOf = (board: Piece[], seat: number) => board.findIndex((p) => p?.seat === seat && p.kind === "K");
export const inCheck = (board: Piece[], seat: number) => attacked(board, kingOf(board, seat), other(seat));

/** ルールどおりに動けるか（自分のキングがねらわれる手は入れない）を見る前の手 */
function pseudoFrom(s: ChessState, from: number): number[] {
  const p = s.board[from];
  if (!p) return [];
  const [r, c] = rc(from);
  const out: number[] = [];
  const free = (rr: number, cc: number) => inside(rr, cc) && !s.board[at(rr, cc)];
  const foe = (rr: number, cc: number) => inside(rr, cc) && s.board[at(rr, cc)]?.seat === other(p.seat);
  const jump = (dirs: number[][]) => {
    for (const [dr, dc] of dirs) if (free(r + dr, c + dc) || foe(r + dr, c + dc)) out.push(at(r + dr, c + dc));
  };
  const slide = (dirs: number[][]) => {
    for (const [dr, dc] of dirs) {
      let rr = r + dr;
      let cc = c + dc;
      while (free(rr, cc)) {
        out.push(at(rr, cc));
        rr += dr;
        cc += dc;
      }
      if (foe(rr, cc)) out.push(at(rr, cc));
    }
  };
  switch (p.kind) {
    case "P": {
      const f = forward(p.seat);
      if (free(r + f, c)) {
        out.push(at(r + f, c));
        if (r === homeRow(p.seat) + f && free(r + 2 * f, c)) out.push(at(r + 2 * f, c));
      }
      for (const dc of [-1, 1]) if (foe(r + f, c + dc) || (inside(r + f, c + dc) && at(r + f, c + dc) === s.ep)) out.push(at(r + f, c + dc));
      break;
    }
    case "N":
      jump(KNIGHT);
      break;
    case "K": {
      jump(KING);
      // キャスリング：キングとルークが動いていなくて、間が空いていて、キングが通るマスがねらわれていない
      const hr = homeRow(p.seat);
      if (from === at(hr, 4) && !inCheck(s.board, p.seat)) {
        const foeSeat = other(p.seat);
        const [ks, qs] = s.castle[p.seat];
        if (ks && free(hr, 5) && free(hr, 6) && !attacked(s.board, at(hr, 5), foeSeat)) out.push(at(hr, 6));
        if (qs && free(hr, 3) && free(hr, 2) && free(hr, 1) && !attacked(s.board, at(hr, 3), foeSeat)) out.push(at(hr, 2));
      }
      break;
    }
    case "R":
      slide(ROOK);
      break;
    case "B":
      slide(BISHOP);
      break;
    case "Q":
      slide(ROOK);
      slide(BISHOP);
      break;
  }
  return out;
}

/** 盤だけを動かす（キャスリングのルーク・アンパッサン・成りも） */
function moveOnBoard(board: Piece[], from: number, to: number, ep: number, promote: PromoteKind = "Q"): { board: Piece[]; took: Kind | null } {
  const b = [...board];
  const p = b[from]!;
  const [fr, fc] = rc(from);
  const [, tc] = rc(to);
  let took = b[to]?.kind ?? null;
  if (p.kind === "P" && to === ep && fc !== tc && !b[to]) {
    took = "P";
    b[at(fr, tc)] = null;
  }
  if (p.kind === "K" && Math.abs(tc - fc) === 2) {
    const rookFrom = at(fr, tc > fc ? N - 1 : 0);
    b[at(fr, (fc + tc) / 2)] = b[rookFrom];
    b[rookFrom] = null;
  }
  b[from] = null;
  b[to] = isPromotion(board, from, to) ? { seat: p.seat, kind: promote } : p;
  return { board: b, took };
}

/** ポーンが一番奥に着く手か（なるコマを選ぶ） */
export function isPromotion(board: Piece[], from: number, to: number): boolean {
  const p = board[from];
  return !!p && p.kind === "P" && rc(to)[0] === homeRow(other(p.seat));
}

/** マス from のコマが動けるマス */
export function stepsFrom(s: ChessState, from: number): number[] {
  const p = s.board[from];
  if (!p) return [];
  return pseudoFrom(s, from).filter((to) => !inCheck(moveOnBoard(s.board, from, to, s.ep).board, p.seat));
}

/** 席 seat が動かせる手（取る手を先に。CPU が早く読めるように。なる手は、クイーンとナイトだけを読む） */
export function movesOf(s: ChessState, seat: number): ChessAction[] {
  const list: ChessAction[] = [];
  s.board.forEach((p, i) => {
    if (p?.seat === seat)
      for (const to of stepsFrom(s, i)) {
        if (isPromotion(s.board, i, to)) list.push({ type: "move", from: i, to, promote: "Q" }, { type: "move", from: i, to, promote: "N" });
        else list.push({ type: "move", from: i, to });
      }
  });
  const gain = (a: ChessAction) => (s.board[a.to] ? POINTS[s.board[a.to]!.kind] * 10 - POINTS[s.board[a.from]!.kind] : 0);
  return list.sort((a, b) => gain(b) - gain(a));
}

const hasMove = (s: ChessState, seat: number) => s.board.some((p, i) => p?.seat === seat && stepsFrom(s, i).length > 0);

export const pointsOf = (s: { board: Piece[] }, seat: number) => s.board.reduce((n, p) => n + (p?.seat === seat ? POINTS[p.kind] : 0), 0);

/** どちらも詰ませられない（キングだけ、キングとビショップかナイト1つだけ、同じ色のマスのビショップだけ） */
function cannotMate(board: Piece[]): boolean {
  const rest = board.flatMap((p, i) => (p && p.kind !== "K" ? [{ ...p, i }] : []));
  if (rest.length === 0 || (rest.length === 1 && (rest[0].kind === "B" || rest[0].kind === "N"))) return true;
  const color = (i: number) => (Math.floor(i / N) + (i % N)) % 2;
  return rest.every((p) => p.kind === "B") && rest.every((p) => color(p.i) === color(rest[0].i));
}

/** 並びの印（コマ・番・キャスリング・アンパッサン） */
const keyOf = (s: Pick<ChessState, "board" | "turn" | "castle" | "ep">) =>
  s.board.map((p) => (p ? (p.seat ? p.kind.toLowerCase() : p.kind) : ".")).join("") + s.turn + s.castle.flat().map(Number).join("") + s.ep;

function play(s: ChessState, a: ChessAction, seat: number): ChessState {
  const p = s.board[a.from]!;
  const { board, took } = moveOnBoard(s.board, a.from, a.to, s.ep, a.promote ?? "Q");
  const [fr, fc] = rc(a.from);
  const [tr] = rc(a.to);
  // キングやルークが動いたり、ルークが取られたりしたら、そちらのキャスリングはもうできない
  const castle = s.castle.map(([k, q], seat2) => {
    const hr = homeRow(seat2);
    const gone = (sq: number) => a.from === sq || a.to === sq;
    if (gone(at(hr, 4))) return [false, false] as [boolean, boolean];
    return [k && !gone(at(hr, N - 1)), q && !gone(at(hr, 0))] as [boolean, boolean];
  });
  const ep = p.kind === "P" && Math.abs(tr - fr) === 2 ? at((fr + tr) / 2, fc) : -1;
  const foe = other(seat);
  const reset = p.kind === "P" || took !== null;
  const quiet = reset ? 0 : s.quiet + 1;
  const key = keyOf({ board, turn: foe, castle, ep });
  const seen = reset ? [key] : [...s.seen, key];
  const next: ChessState = {
    ...s,
    board,
    castle,
    ep,
    turn: foe,
    moves: s.moves + 1,
    quiet,
    seen,
    last: { from: a.from, to: a.to, took },
    check: inCheck(board, foe),
    winner: null,
    end: null,
  };
  if (!hasMove(next, foe)) return next.check ? { ...next, winner: seat, end: "mate" } : { ...next, winner: -1, end: "stalemate" };
  if (cannotMate(board)) return { ...next, winner: -1, end: "material" };
  if (quiet >= QUIET_LIMIT) return { ...next, winner: -1, end: "fifty" };
  if (seen.filter((k) => k === key).length >= REPEAT_LIMIT) return { ...next, winner: -1, end: "repeat" };
  return next;
}

/** 真ん中に近いほど大きい（0〜3） */
const center = (i: number) => {
  const [r, c] = rc(i);
  return 3 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5)) + 0.5;
};

function evaluate(s: ChessState, me: number): number {
  if (s.winner === me) return 100000 - s.moves;
  if (s.winner === other(me)) return -100000 + s.moves;
  if (s.winner === -1) return 0;
  let v = 0;
  s.board.forEach((p, i) => {
    if (!p) return;
    let x = POINTS[p.kind] * 100;
    if (p.kind === "N" || p.kind === "B") x += center(i) * 8;
    else if (p.kind === "P") {
      const adv = p.seat === 0 ? N - 2 - Math.floor(i / N) : Math.floor(i / N) - 1;
      x += adv * 6 + (center(i) >= 2 ? 6 : 0);
    } else if (p.kind === "Q") x += center(i) * 2;
    v += p.seat === me ? x : -x;
  });
  if (s.check) v += s.turn === me ? -20 : 20;
  return v;
}

const BACK: Kind[] = ["R", "N", "B", "Q", "K", "B", "N", "R"];

export const rules = defineRules<ChessState, ChessAction, Record<string, never>>({
  id: "chess",
  name: "チェス",
  ...duoRules(),
  category: "board",
  description: "6種類のコマで、相手のキングを追いつめる。逃げられなくしたら勝ち",
  howToPlay: [
    "コマの動き：キングは周りに1マス。クイーンは縦・横・斜めにどこまでも。ルークは縦・横に、ビショップは斜めにどこまでも。ナイトは「前に2つ・横に1つ」の形でとびこえて進みます。",
    "ポーンは前に1マス（最初だけ2マスも）進み、斜め前の相手のコマを取ります。一番奥まで行くと、クイーン・ルーク・ビショップ・ナイトのどれかに（選んで）なります。",
    "相手のコマのいるマスに動くと、そのコマを取れます。名前の横の点は、残っている自分のコマの点の合計です（クイーン9・ルーク5・ビショップ3・ナイト3・ポーン1）。",
    "キングがねらわれている（チェック）ときは、必ずよけます。どうやってもよけられなくしたら（チェックメイト）勝ち。",
    "特別な動き：キャスリング（動いていないキングとルークで、キングを2マス横に動かし、ルークを反対側に置く）・アンパッサン（2マス進んで横に来たポーンを、斜めに進んで取る）もできます。",
    "引き分け：動ける手がないのにチェックされていないとき（ステイルメイト）、どちらも詰ませられないコマしかないとき、おたがい50手ずつポーンが動かずコマも取られなかったとき、同じ並びが3回目になったとき。",
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, _seed, _players, names) => {
    const s: ChessState = {
      ...duoBase(names),
      board: Array.from({ length: N * N }, (_, i): Piece => {
        const [r, c] = rc(i);
        if (r === 0) return { seat: 1, kind: BACK[c] };
        if (r === 1) return { seat: 1, kind: "P" };
        if (r === N - 2) return { seat: 0, kind: "P" };
        if (r === N - 1) return { seat: 0, kind: BACK[c] };
        return null;
      }),
      turn: 0,
      castle: [
        [true, true],
        [true, true],
      ],
      ep: -1,
      moves: 0,
      quiet: 0,
      seen: [],
      last: null,
      check: false,
      winner: null,
      end: null,
    };
    return { ...s, seen: [keyOf(s)] };
  },
  ...turnRules((s) => s.winner !== null, (s, a, player) => {
    if (a?.type !== "move" || !Number.isInteger(a.from) || !Number.isInteger(a.to)) return { ok: false, reason: "その操作はできません" };
    if (a.promote !== undefined && !PROMOTE_KINDS.includes(a.promote)) return { ok: false, reason: "その操作はできません" };
    if (s.board[a.from]?.seat !== player) return { ok: false, reason: "自分のコマを動かします" };
    if (!stepsFrom(s, a.from).includes(a.to))
      return { ok: false, reason: pseudoFrom(s, a.from).includes(a.to) ? "キングがねらわれてしまうので、動けません" : "そこには動けません" };
    return { ok: true, state: play(s, { type: "move", from: a.from, to: a.to, promote: a.promote }, player) };
  }),
  getResult: (s) => {
    if (s.winner === null) return null;
    if (s.winner === -1)
      return {
        winner: null,
        reason:
          s.end === "stalemate"
            ? "動ける手がない（ステイルメイト）"
            : s.end === "material"
              ? "どちらも詰ませられない"
              : s.end === "fifty"
                ? "50手のあいだ、ポーンも動かずコマも取られなかった"
                : "同じ並びが3回目になった",
      };
    return { winner: s.winner, reason: `${labelOf(s.names, s.winner)}がチェックメイト` };
  },
  cpuAction: (s, p, seed, level) =>
    levelSearch(s, p, level, seed, {
      moves: (st) => movesOf(st, st.turn),
      play: (st, a) => play(st, a, st.turn),
      turn: (st) => (st.winner !== null ? -1 : st.turn),
      evaluate,
      depth: [1, 3, 4],
    }),
});

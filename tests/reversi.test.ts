import assert from "node:assert/strict";
import { applyAction, countStones, createInitialState, flipsFor, legalMoves } from "../src/games/reversi/engine";
import type { ReversiAction, ReversiState, Stone } from "../src/games/reversi/types";
import { cpuAction, internals } from "../src/games/reversi/cpu";
import { seededRandom } from "../src/platform/random";
import { CPU_LEVELS } from "../src/platform/types";
import { test } from "vitest";

/** 盤面を文字列で指定してテスト用の状態を作る。x が席0（黒）、o が席1（白）、. が空き */
function make(rows: string[], turn: 0 | 1 = 0): ReversiState {
  const s = createInitialState();
  s.board = rows.map((row) => [...row].map((ch): Stone => (ch === "x" ? 0 : ch === "o" ? 1 : null)));
  s.turn = turn;
  return s;
}
const put = (r: number, c: number): ReversiAction => ({ type: "place", to: [r, c] });

function ok(r: ReturnType<typeof applyAction>): ReversiState {
  if (!r.ok) throw new Error(`指し手が拒否されました: ${r.reason}`);
  return r.state;
}

test("初期配置は中央に黒白2つずつ・黒が先", () => {
  const s = createInitialState();
  assert.equal(s.board.length, 8);
  assert.equal(s.board[0].length, 8);
  assert.deepEqual(countStones(s.board), [2, 2]);
  assert.equal(s.board[3][3], 1);
  assert.equal(s.board[3][4], 0);
  assert.equal(s.turn, 0);
});

test("初期局面で黒が置けるのは4か所", () => {
  const moves = legalMoves(createInitialState().board, 0).map(([r, c]) => `${r},${c}`).sort();
  assert.deepEqual(moves, ["2,3", "3,2", "4,5", "5,4"]);
});

test("置くと挟んだ石が裏返り、手番が移る", () => {
  const s = ok(applyAction(createInitialState(), put(2, 3), 0));
  assert.equal(s.board[2][3], 0);
  assert.equal(s.board[3][3], 0);
  assert.deepEqual(countStones(s.board), [4, 1]);
  assert.equal(s.turn, 1);
  assert.deepEqual(s.lastMove, { to: [2, 3], flipped: [[3, 3]] });
});

test("手番違い・石のあるマス・挟めないマス・盤の外は拒否", () => {
  const s = createInitialState();
  assert.equal(applyAction(s, put(2, 3), 1).ok, false);
  assert.equal(applyAction(s, put(3, 3), 0).ok, false);
  assert.equal(applyAction(s, put(0, 0), 0).ok, false);
  assert.equal(applyAction(s, put(8, 0), 0).ok, false);
  assert.equal(applyAction(s, { type: "pass" } as unknown as ReversiAction, 0).ok, false);
});

test("複数の方向を同時に裏返す", () => {
  const s = make([
    "x.x.....",
    ".oo.....",
    "xo......",
    "........",
    "........",
    "........",
    "........",
    "........",
  ]);
  const flips = flipsFor(s.board, [0, 1], 0);
  assert.equal(flips.length, 0); // 上の行は空きで、挟めない
  const f2 = flipsFor(s.board, [2, 2], 0).map(([r, c]) => `${r},${c}`).sort();
  // 左へ (2,1)、上へ (1,2)、左上へ (1,1)
  assert.deepEqual(f2, ["1,1", "1,2", "2,1"]);
});

test("相手が置けなければパスして同じ人の番", () => {
  // 黒が (0,2) に置くと白は置き場がなく、黒はまだ (6,5) に置ける
  const s = make([
    "xo......",
    "........",
    "........",
    "........",
    "........",
    "........",
    "......ox",
    "........",
  ]);
  const t = ok(applyAction(s, put(0, 2), 0));
  assert.deepEqual(legalMoves(t.board, 1), []);
  assert.equal(t.result, null);
  assert.equal(t.passed, 1);
  assert.equal(t.turn, 0);
});

test("どちらも置けなくなったら石の数で勝敗", () => {
  const s = make([
    "xo......",
    "........",
    "........",
    "........",
    "........",
    "........",
    "........",
    "........",
  ]);
  const t = ok(applyAction(s, put(0, 2), 0));
  assert.deepEqual(t.result, { winner: 0, counts: [3, 0] });
  assert.equal(applyAction(t, put(1, 1), 0).ok, false);
});

test("同数なら引き分け", () => {
  // 黒が右下の角に置くと、左の白1つだけを裏返して 32 対 32 で盤が埋まる
  const s = make([
    "xxxxxxxx",
    "xxxxxxxx",
    "xxxxxxxx",
    "xxxooooo",
    "oooooooo",
    "oooooooo",
    "ooooooxx",
    "oooooxo.",
  ]);
  assert.deepEqual(countStones(s.board), [30, 33]);
  const t = ok(applyAction(s, put(7, 7), 0));
  assert.deepEqual(t.lastMove?.flipped, [[7, 6]]);
  assert.deepEqual(t.result, { winner: null, counts: [32, 32] });
});

test("同じ盤から同じ手順なら必ず同じ局面（決定的）", () => {
  const seq: [number, number][] = [[2, 3], [2, 2], [2, 1], [1, 1]];
  const run = () => {
    let s = createInitialState();
    for (const [r, c] of seq) {
      const res = applyAction(s, put(r, c), s.turn);
      if (!res.ok) break;
      s = res.state;
    }
    return JSON.stringify(s);
  };
  assert.equal(run(), run());
});

test("最後まで打つと必ず終局し、石の数は合う", () => {
  let seed = 12345;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let game = 0; game < 30; game++) {
    let s = createInitialState();
    let plies = 0;
    while (!s.result) {
      const moves = legalMoves(s.board, s.turn);
      assert.ok(moves.length > 0, "手番の人は必ず置ける");
      s = ok(applyAction(s, put(...moves[Math.floor(rand() * moves.length)]), s.turn));
      plies++;
      assert.ok(plies <= 60);
    }
    const [b, w] = s.result.counts;
    assert.deepEqual(countStones(s.board), [b, w]);
    assert.equal(s.result.winner, b === w ? null : b > w ? 0 : 1);
  }
});

test("CPU：いつも置けるマスを選び、CPU どうしで最後まで打てる。同じシードなら同じ手", () => {
  // 強さごとに1局ずつ（強いを何局も打つと、それだけで時間切れに近くなるため）。
  // 同じ手かどうか（2回目の計算）は、重い強い CPU では最初の数手だけ確かめる
  for (const level of CPU_LEVELS) {
    let s = createInitialState();
    let n = 0;
    while (!s.result) {
      const a = cpuAction(s, s.turn, level * 1000 + n, level);
      if (level < 2 || n < 6) assert.deepEqual(a, cpuAction(s, s.turn, level * 1000 + n, level));
      const r = applyAction(s, a, s.turn);
      if (!r.ok) throw new Error(r.reason);
      s = r.state;
      n++;
    }
  }
});

test("CPU：角を取れるときは角を取る", () => {
  // 白（席1）の番。左上の角（0,0）にも、真ん中の周りにも置ける
  const s = make([
    ".xo.....",
    "........",
    "........",
    "...ox...",
    "...xo...",
    "........",
    "........",
    "........",
  ], 1);
  assert.ok(legalMoves(s.board, 1).length > 1);
  assert.deepEqual(cpuAction(s, 1, 1), { type: "place", to: [0, 0] });
});

test("CPU の中の盤：置けるマスと、置いたあとの盤・手番・終局が、エンジンと同じ", () => {
  for (let game = 0; game < 30; game++) {
    const rand = seededRandom(game + 1);
    let s = createInitialState();
    while (!s.result) {
      const legal = legalMoves(s.board, s.turn);
      assert.deepEqual(internals.moves(s), legal.map(([r, c]) => r * 8 + c).sort((a, b) => a - b));
      const to = legal[Math.floor(rand() * legal.length)];
      const r = applyAction(s, { type: "place", to }, s.turn);
      if (!r.ok) throw new Error(r.reason);
      const q = internals.play(s, to[0] * 8 + to[1]);
      assert.deepEqual(q.board, Array.from(internals.fromState(r.state).board));
      assert.equal(q.over, !!r.state.result);
      if (!r.state.result) assert.equal(q.turn, r.state.turn);
      s = r.state;
    }
  }
});

test("CPU：終盤は最後まで読み切る（勝てる手順があれば勝つ）", () => {
  // 空きマスが少ない終盤。CPU どうしで打ち切って、CPU 側が石の差を最大にする手を選んでいるかは
  // 全部の手を読み比べて確かめる
  const rows = [
    "xxxxxxxx",
    "xxoooooo",
    "xoxooxoo",
    "xooxoxoo",
    "xoooxooo",
    "xoooooxo",
    "xoooooo.",
    "xxxxxx..",
  ];
  const s = make(rows, 0);
  const finalDiff = (st: ReversiState, me: 0 | 1): number => {
    if (st.result) return st.result.counts[me] - st.result.counts[me === 0 ? 1 : 0];
    const vals = legalMoves(st.board, st.turn).map((to) => {
      const r = applyAction(st, { type: "place", to }, st.turn);
      if (!r.ok) throw new Error(r.reason);
      return finalDiff(r.state, me);
    });
    return st.turn === me ? Math.max(...vals) : Math.min(...vals);
  };
  const best = finalDiff(s, 0);
  const a = cpuAction(s, 0, 1);
  const r = applyAction(s, a, 0);
  if (!r.ok) throw new Error(r.reason);
  assert.equal(finalDiff(r.state, 0), best);
});


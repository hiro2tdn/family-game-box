import assert from "node:assert/strict";
import { test } from "vitest";
import { rules as dominoes, TILES } from "../src/games/dominoes/rules";
import { fiveAt, N, rules as gomoku } from "../src/games/gomoku/rules";
import { battle, campOf, hqOf, K, rules as gunjin, SET, targetsOf, type GunjinState } from "../src/games/gunjin/rules";
import { canMove, move, solved, startTowers } from "../src/games/hanoi/rules";
import { judge } from "../src/games/hitblow/rules";
import { rules as hoi } from "../src/games/hoi/rules";
import { capturesOf, cellOf, GOAL, movesOf as ludoMoves, rules as ludo } from "../src/games/ludo/rules";

test("五目並べ：5つ並んだら勝ち（4つではまだ）", () => {
  const board = Array(N * N).fill(-1);
  for (let c = 0; c < 4; c++) board[3 * N + c] = 0;
  assert.equal(fiveAt(board, 3 * N + 3, 0).length, 0);
  board[3 * N + 4] = 0;
  assert.equal(fiveAt(board, 3 * N + 4, 0).length, 5);
  let s = gomoku.createInitialState({}, 1, 2, ["a", "b"]);
  s = { ...s, board: board.map((v, i) => (i === 3 * N + 4 ? -1 : v)) };
  const r = gomoku.applyAction(s, { type: "put", at: 3 * N + 4 }, 0);
  assert.ok(r.ok);
  if (r.ok) assert.equal(gomoku.getResult(r.state)?.winner, 0);
});

test("軍人将棋：駒は23枚、強さのくらべ方", () => {
  assert.equal(SET.length, 23);
  assert.equal(campOf(0).length, 23);
  assert.equal(battle(K.taisho, 1, null), "win");
  assert.equal(battle(K.spy, K.taisho, null), "win", "スパイが攻めれば大将に勝つ");
  assert.equal(battle(K.taisho, K.spy, null), "win");
  assert.equal(battle(K.taisho, K.mine, null), "lose", "地雷にぶつかると負け");
  assert.equal(battle(K.engineer, K.mine, null), "win");
  assert.equal(battle(K.plane, K.mine, null), "win");
  assert.equal(battle(3, 3, null), "both");
  assert.equal(battle(K.tank, K.flag, 2), "lose", "軍旗はうしろの駒の強さ");
  assert.equal(battle(K.tank, K.flag, null), "win");
  assert.equal(battle(K.plane, 3, null), "win", "飛行機は将官にだけ負ける");
  assert.equal(battle(K.plane, 2, null), "lose");
  assert.equal(battle(K.tank, 3, null), "win", "タンクは佐官に勝つ");
  assert.equal(battle(K.tank, 2, null), "lose");
  assert.equal(battle(K.engineer, K.tank, null), "win", "工兵はタンクに勝つ");
  assert.equal(battle(K.tank, K.plane, null), "lose");
  assert.equal(battle(K.cavalry, K.engineer, null), "win");
  assert.equal(battle(8, K.cavalry, null), "win");
});

test("軍人将棋：川は突入口からしか渡れない（飛行機はどこでも）", () => {
  const s0 = gunjin.createInitialState({}, 3, 2, ["a", "b"]);
  const cells: GunjinState["cells"] = Array(48).fill(null);
  // 席0 の前の列（4行目）。0列目は突入口ではない、1列目は突入口
  cells[4 * 6 + 0] = { seat: 0, kind: 3 };
  cells[4 * 6 + 1] = { seat: 0, kind: 3 };
  cells[4 * 6 + 2] = { seat: 0, kind: K.plane };
  cells[5 * 6 + 3] = { seat: 0, kind: K.engineer };
  cells[0] = { seat: 1, kind: 7 };
  const s = { ...s0, cells, setup: false, turn: 0 };
  assert.ok(!targetsOf(s, 4 * 6 + 0).includes(3 * 6 + 0));
  assert.ok(targetsOf(s, 4 * 6 + 1).includes(3 * 6 + 1));
  assert.ok(targetsOf(s, 4 * 6 + 2).includes(3 * 6 + 2));
  assert.ok(!targetsOf(s, 5 * 6 + 3).includes(3 * 6 + 3), "工兵も突入口でない列は渡れない");
});

test("軍人将棋：少佐以上で相手の司令部に入ったら勝ち", () => {
  const s0 = gunjin.createInitialState({}, 3, 2, ["a", "b"]);
  const cells: GunjinState["cells"] = Array(48).fill(null);
  const hq = hqOf(1);
  cells[hq + 6] = { seat: 0, kind: 5 };
  cells[40] = { seat: 0, kind: K.mine };
  cells[20] = { seat: 1, kind: 7 };
  const s = { ...s0, cells, setup: false, turn: 0 };
  assert.ok(targetsOf(s, hq + 6).includes(hq));
  const r = gunjin.applyAction(s, { type: "move", from: hq + 6, to: hq }, 0);
  assert.ok(r.ok);
  if (r.ok) assert.equal(gunjin.getResult(r.state)?.winner, 0);
});

test("ルドー：6で駒を出せる。相手の駒に止まるとふり出しへ（安全なマスはのぞく）", () => {
  const s0 = ludo.createInitialState({}, 1, 2, ["a", "b"]);
  assert.deepEqual(ludoMoves(s0, 0, 5), []);
  assert.deepEqual(ludoMoves(s0, 0, 6), [0, 1, 2, 3]);
  // 席0 の駒が 3 にいて、席1 の駒が同じマスにいる
  const cell = cellOf(2, 0, 5);
  const theirPos = (cell - cellOf(2, 1, 0) + 52) % 52;
  const s = { ...s0, pieces: [[3, -1, -1, -1], [theirPos, -1, -1, -1]], die: 2 };
  assert.deepEqual(capturesOf(s, 0, 0, 2), [1]);
  const r = ludo.applyAction(s, { type: "move", piece: 0 }, 0);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.state.pieces[1], [-1, -1, -1, -1]);
  // ゴールはちょうどの目で
  assert.deepEqual(ludoMoves({ ...s0, pieces: [[GOAL - 2, GOAL, GOAL, GOAL], [-1, -1, -1, -1]] }, 0, 3), []);
});

test("ドミノ：はしと同じ目だけつなげる。つなげた牌の向きをそろえる", () => {
  const s0 = dominoes.createInitialState({}, 1, 2, ["a", "b"]);
  const t = (a: number, b: number) => TILES.findIndex(([x, y]) => x === a && y === b);
  const s = { ...s0, hands: [[t(2, 5), t(1, 3)], [t(0, 0)]], line: [{ tile: t(3, 5), pips: [3, 5] as [number, number] }], turn: 0 };
  assert.equal(dominoes.applyAction(s, { type: "play", tile: t(2, 5), side: "left" }, 0).ok, false);
  const r = dominoes.applyAction(s, { type: "play", tile: t(2, 5), side: "right" }, 0);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.state.line[1].pips, [5, 2]);
});

test("ハノイの塔：小さい円盤の上に大きい円盤は置けない", () => {
  let t = startTowers();
  assert.ok(canMove(t, 0, 1));
  t = move(t, 0, 1);
  assert.equal(canMove(t, 0, 1), false);
  const moves: [number, number][] = [];
  const solve = (n: number, a: number, b: number, c: number) => {
    if (!n) return;
    solve(n - 1, a, c, b);
    moves.push([a, c]);
    solve(n - 1, b, a, c);
  };
  let u = startTowers();
  solve(u[0].length, 0, 1, 2);
  for (const [a, b] of moves) u = move(u, a, b);
  assert.ok(solved(u));
});

test("ヒット＆ブロー：ヒットとブローの数", () => {
  assert.deepEqual(judge([1, 2, 3], [1, 3, 9]), { hit: 1, blow: 1 });
  assert.deepEqual(judge([1, 2, 3], [4, 5, 6]), { hit: 0, blow: 0 });
});

test("あっち向いてホイ：同じ向きを向いた人の数だけ、指す人に点", () => {
  const s = hoi.createInitialState({}, 1, 3, []);
  let st = s;
  for (const [p, v] of [[0, "up"], [1, "up"], [2, "left"]] as const) {
    const r = hoi.applyAction(st, { type: "pick", value: v }, p);
    assert.ok(r.ok);
    if (r.ok) st = r.state;
  }
  assert.deepEqual(st.scores, [1, 0, 0]);
});

import assert from "node:assert/strict";
import { test } from "vitest";
import { fiveAt, N, rules as gomoku } from "../src/games/gomoku/rules";
import { battle, campOf, hqOf, K, rules as gunjin, SET, targetsOf, type GunjinState } from "../src/games/gunjin/rules";
import { judge } from "../src/games/hitblow/rules";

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

test("ヒット＆ブロー：ヒットとブローの数", () => {
  assert.deepEqual(judge([1, 2, 3], [1, 3, 9]), { hit: 1, blow: 1 });
  assert.deepEqual(judge([1, 2, 3], [4, 5, 6]), { hit: 0, blow: 0 });
});

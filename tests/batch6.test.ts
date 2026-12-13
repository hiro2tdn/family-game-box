import { assert, test } from "vitest";
import { legalMoves, rules as bg, type BgState } from "../src/games/backgammon/rules";
import { canPlace, cellsAt, rules as blocks, type BlocksState } from "../src/games/blocks/rules";
import { rules as goodbad, type GoodBadState } from "../src/games/goodbad/rules";

test("バックギャモン：目は1つしか使えないなら大きい目。2つ使えるなら2つ使う並びだけ", () => {
  const s0 = bg.createInitialState({}, 3, 2, ["あ", "い"]) as BgState;
  // 席0のコマは 6 の点に1つだけ。相手が 0〜4 の点をふさいでいる（1の目は使えない）
  const points = Array(24).fill(0);
  points[6] = 1;
  points[5] = -2;
  points[4] = -2;
  points[3] = -2;
  points[2] = -2;
  points[1] = -2;
  points[0] = -2;
  const s: BgState = { ...s0, points, bar: [0, 0], off: [14, 0], turn: 0, dice: [1, 6], rolled: [1, 6] };
  // 6 の目で 6→0 はふさがれていて、1 の目で 6→5 もふさがれている：どちらも動けない
  assert.deepEqual(legalMoves(s), []);
  const t: BgState = { ...s, points: points.map((v, i) => (i === 5 ? 0 : v)) };
  // 6 を先に使う手はない（6→0 はふさがれ、まだ全部陣地に入っていない）。1 で 6→5 へ進めば、6 でゴールへ出せる
  assert.deepEqual(legalMoves(t), [{ type: "move", from: 6, die: 1 }]);
});

test("ブロック陣取り：最初は角、そのあとは自分のブロックと角だけでくっつく", () => {
  const s = blocks.createInitialState({}, 1, 2, ["あ", "い"]) as BlocksState;
  const one = cellsAt(s.size, 0, 0, 0)!;
  assert.isTrue(canPlace(s, 0, one));
  assert.isFalse(canPlace(s, 0, cellsAt(s.size, 0, 0, 1)!));
  const r = blocks.applyAction(s, { type: "place", piece: 0, o: 0, at: 0 }, 0);
  assert.isTrue(r.ok);
  if (!r.ok) return;
  const st = { ...r.state, turn: 0 };
  assert.isFalse(canPlace(st, 0, [1]));
  assert.isTrue(canPlace(st, 0, [st.size + 1]));
});

test("いい子わるい子：わるい子を全部取らせたら勝ち、いい子が角から出たら勝ち", () => {
  const s0 = goodbad.createInitialState({}, 5, 2, ["あ", "い"]) as GoodBadState;
  const board: GoodBadState["board"] = Array(36).fill(null);
  board[0] = { seat: 0, good: true };
  board[20] = { seat: 1, good: true };
  const s: GoodBadState = { ...s0, board, turn: 0 };
  const out = goodbad.applyAction(s, { type: "move", from: 0, to: -1 }, 0);
  assert.isTrue(out.ok && out.state.over && out.state.winner === 0);
  const bad = { ...s, board: board.map((p, i) => (i === 1 ? { seat: 1, good: false } : p)), taken: [[1, 2, 3].map(() => ({ seat: 1, good: false })), []] };
  const r = goodbad.applyAction(bad, { type: "move", from: 0, to: 1 }, 0);
  assert.isTrue(r.ok && r.state.over && r.state.winner === 1);
});

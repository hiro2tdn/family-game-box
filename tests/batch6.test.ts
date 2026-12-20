import { assert, test } from "vitest";
import { canPlace, cellsAt, rules as blocks, type BlocksState } from "../src/games/blocks/rules";
import { rules as goodbad, type GoodBadState } from "../src/games/goodbad/rules";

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

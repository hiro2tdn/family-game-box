import { assert, test } from "vitest";
import { fits } from "../src/games/quickshed/rules";
import { playableOf, rules as onecard, type OneCardState } from "../src/games/onecard/rules";

// カードの番号 = マーク×13 + (数-1)
const c = (suit: number, rank: number) => suit * 13 + rank - 1;

test("早出し：1つちがい（13 と 1 もつながる）", () => {
  assert.isTrue(fits(c(0, 5), c(1, 6)));
  assert.isTrue(fits(c(0, 13), c(1, 1)));
  assert.isFalse(fits(c(0, 5), c(1, 7)));
});

test("ひみつの1枚：7 は 5 か 6 と一緒なら出さないといけない。くらべっこは小さいほうがアウト", () => {
  const s0 = onecard.createInitialState({}, 2, 3, ["あ", "い", "う"]) as OneCardState;
  assert.deepEqual(playableOf({ ...s0, hands: [[7, 6], [2], [3]] }, 0), [7]);
  const s: OneCardState = { ...s0, turn: 0, hands: [[3, 5], [2], [8]], safe: [false, false, false], out: [false, false, false] };
  const r = onecard.applyAction(s, { type: "play", card: 3, target: 1 }, 0);
  assert.isTrue(r.ok);
  if (r.ok) assert.isTrue(r.state.out[1]);
});

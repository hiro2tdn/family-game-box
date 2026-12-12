import { expect, test } from "vitest";
import { ALL, BOARD, boardOf, isTrio, triosIn } from "../src/games/trio/rules";

test("そろい：どの見た目も、3枚とも同じか3枚ともばらばら", () => {
  const c = (shape: number, color: number, count: number) => ({ shape, color, count });
  expect(isTrio(c(0, 0, 0), c(0, 1, 1), c(0, 2, 2))).toBe(true);
  expect(isTrio(c(0, 0, 0), c(1, 1, 1), c(2, 2, 2))).toBe(true);
  expect(isTrio(c(0, 0, 0), c(0, 0, 1), c(0, 1, 2))).toBe(false); // 色が2つ同じ
  expect(ALL.length).toBe(27);
});

test("9枚には、そろいが1〜2組ある（シードで同じ並び）", () => {
  for (let k = 0; k < 30; k++) {
    const b = boardOf(7, k);
    expect(b.length).toBe(BOARD);
    expect(new Set(b.map((x) => `${x.shape}${x.color}${x.count}`)).size).toBe(BOARD);
    const n = triosIn(b);
    expect(n >= 1 && n <= 2).toBe(true);
    expect(boardOf(7, k)).toEqual(b);
  }
});

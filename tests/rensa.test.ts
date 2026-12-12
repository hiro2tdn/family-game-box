import { expect, test } from "vitest";
import { COLS, emptyGrid, fits, groupsToPop, lock, pairsOf, popPoints, resolveAll, rotate, ROWS, settle, shift, spawn, dropped, type Grid } from "../src/games/rensa/rules";

/** 下から書いた行で盤を作る（"." は空き、数字は色） */
function gridOf(rows: string[]): Grid {
  const g = emptyGrid();
  rows.forEach((row, k) => {
    const y = ROWS - rows.length + k;
    [...row].forEach((ch, x) => {
      if (ch !== ".") g[y * COLS + x] = Number(ch);
    });
  });
  return g;
}

test("4つつながると消え、落ちてまた4つそろうと連鎖になる", () => {
  // 下の段の 0 が4つで消え、上の 1 が落ちて 1 が4つそろう
  const g = gridOf([
    "1.....",
    "0111..",
    "000...",
  ]);
  expect(groupsToPop(g).length).toBe(1);
  const r = resolveAll(g);
  expect(r.chain).toBe(2);
  expect(r.points).toBe(popPoints(4, 1) + popPoints(4, 2));
  expect(popPoints(4, 2)).toBe(160);
  expect(r.grid.filter((c) => c >= 0).length).toBe(0);
});

test("3つでは消えない", () => {
  expect(groupsToPop(gridOf(["000..."])).length).toBe(0);
});

test("浮いたドロップは下へ落ちる", () => {
  const g = settle(gridOf(["2.....", "......", "......"]));
  expect(g[(ROWS - 1) * COLS]).toBe(2);
});

test("組は落とすと一番下まで行き、かべで回すとずれる", () => {
  const g = emptyGrid();
  let p = spawn([0, 1]);
  p = dropped(g, p);
  expect(p.y).toBe(ROWS - 1);
  const placed = lock(g, p);
  expect(placed[(ROWS - 1) * COLS + 2]).toBe(0);
  expect(placed[(ROWS - 2) * COLS + 2]).toBe(1);
  // 右はしで右に回すと、軸が左にずれる
  let q = spawn([0, 1]);
  q = { ...q, y: 3 };
  while (shift(g, q, 1)) q = shift(g, q, 1)!;
  const r = rotate(g, q)!;
  expect(r.rot).toBe(1);
  expect(r.x).toBe(COLS - 2);
  expect(fits(g, r)).toBe(true);
});

test("色の順番はシードで決まる", () => {
  expect(pairsOf(5)).toEqual(pairsOf(5));
  expect(pairsOf(5).slice(0, 2).flat().every((c) => c < 3)).toBe(true);
});

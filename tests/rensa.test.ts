import { expect, test } from "vitest";
import { colorsOf, COLS, dropped, emptyGrid, groupsToPop, lock, popPoints, resolveAll, ROWS, settle, shift, spawn, SPAWN_X, type Grid } from "../src/games/rensa/rules";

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

test("3つつながると消え、落ちてまた3つそろうと連鎖になる", () => {
  // 下の段の 0 が3つで消え、上の 1 が2つ落ちて、右の 1 と3つそろう
  const g = gridOf([
    ".11....",
    "0001...",
  ]);
  expect(groupsToPop(g).length).toBe(1);
  const r = resolveAll(g);
  expect(r.chain).toBe(2);
  expect(r.points).toBe(popPoints(3, 1) + popPoints(3, 2));
  expect(popPoints(3, 2)).toBe(60);
  expect(popPoints(3, 3)).toBe(90);
  expect(r.grid.filter((c) => c >= 0).length).toBe(0);
});

test("2つでは消えない。ななめはつながらない", () => {
  expect(groupsToPop(gridOf(["00....."])).length).toBe(0);
  expect(groupsToPop(gridOf(["0......", ".0.....", "..0...."])).length).toBe(0);
});

test("浮いたドロップは下へ落ちる", () => {
  const g = settle(gridOf(["2......", ".......", "......."]));
  expect(g[(ROWS - 1) * COLS]).toBe(2);
});

test("ドロップはまん中から出て、落とすと一番下まで行き、かべより外へは動かない", () => {
  const g = emptyGrid();
  const p = spawn(1);
  expect(p.x).toBe(SPAWN_X);
  const d = dropped(g, p);
  expect(d.y).toBe(ROWS - 1);
  expect(lock(g, d)[(ROWS - 1) * COLS + SPAWN_X]).toBe(1);
  let q = p;
  while (shift(g, q, -1)) q = shift(g, q, -1)!;
  expect(q.x).toBe(0);
});

test("色の順番はシードで決まる", () => {
  expect(colorsOf(5)).toEqual(colorsOf(5));
  expect(colorsOf(5).slice(0, 4).every((c) => c < 3)).toBe(true);
});

test("じゃまドロップは自分では消えず、となりの色が消えるといっしょに消える", () => {
  const g = gridOf(["4......", "000...."]);
  expect(groupsToPop(g).length).toBe(1);
  expect(resolveAll(g).grid.filter((c) => c >= 0).length).toBe(0);
  expect(groupsToPop(gridOf(["444...."])).length).toBe(0);
});

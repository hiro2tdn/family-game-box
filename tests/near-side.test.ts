/** 自分の側がいつも手前（下）に見えること：盤を回すゲームと、人ごとの列の順 */
import { expect, test } from "vitest";
import { facingMe } from "../src/platform/kit/grid";
import { seatsMeLast } from "../src/platform/ui/PlayerPanel";
import * as blocks from "../src/games/blocks/rules";
import * as halma from "../src/games/halma/rules";

test("ブロックの陣取り：どの席でも、自分の角が一番手前の段に見える", () => {
  for (const players of [2, 3, 4])
    for (let seat = 0; seat < players; seat++) {
      const n = blocks.sizeOf(players);
      const real = facingMe(blocks.startsFar(seat, players) ? 1 : 0, n * n);
      const shown = Array.from({ length: n * n }, (_, v) => v).find((v) => real(v) === blocks.cornerOf(n, seat, players))!;
      expect(Math.floor(shown / n), `${players}人 席${seat}`).toBe(n - 1);
    }
});

test("ブロックの陣取り：2人のときは、向かい合わせの角から始まる", () => {
  expect([0, 1].map((seat) => blocks.cornerOf(12, seat, 2))).toEqual([0, 143]);
});

test("コマの引っこし：どの席でも、自分のコマが手前の3段から始まり、行き先は奥の3段", () => {
  for (const players of [2, 3, 4]) {
    const s = halma.rules.createInitialState({}, 1, players, []);
    const { cols, rows } = halma.G;
    for (let seat = 0; seat < players; seat++) {
      const real = facingMe(halma.startsFar(seat) ? 1 : 0, cols * rows);
      const goal = new Set(halma.goalOf(seat));
      for (let v = 0; v < cols * rows; v++) {
        if (s.cells[real(v)] === seat) expect(Math.floor(v / cols), `${players}人 席${seat}`).toBeGreaterThanOrEqual(rows - 3);
        if (goal.has(real(v))) expect(Math.floor(v / cols), `${players}人 席${seat}`).toBeLessThan(3);
      }
    }
  }
});

test("人ごとの列は、自分が一番下。ほかの人は自分の次の人から番の順", () => {
  expect(seatsMeLast(4, 0)).toEqual([1, 2, 3, 0]);
  expect(seatsMeLast(4, 2)).toEqual([3, 0, 1, 2]);
  expect(seatsMeLast(2, 0)).toEqual([1, 0]);
  expect(seatsMeLast(3, null)).toEqual([0, 1, 2]);
});

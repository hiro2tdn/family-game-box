import { expect, test } from "vitest";
import { balloonsOf, BALLOONS, KINDS } from "../src/games/renda/rules";

test("風船の並びはシードで決まり、割れる大きさは色の範囲に入る", () => {
  for (let seed = 0; seed < 200; seed++) {
    const a = balloonsOf(seed);
    expect(a).toEqual(balloonsOf(seed));
    expect(a).toHaveLength(BALLOONS);
    for (const b of a) {
      expect(b.limit).toBeGreaterThanOrEqual(KINDS[b.kind].min);
      expect(b.limit).toBeLessThanOrEqual(KINDS[b.kind].max);
    }
  }
});

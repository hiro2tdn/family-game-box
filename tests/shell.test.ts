import { expect, test } from "vitest";
import { CARDS, finalSpots, gamesOf, PICTURE_COUNT } from "../src/games/shell/rules";
import { PICTURES } from "../src/platform/ui/Pictures";

test("どのカード？：3枚は違う絵で、聞くカードは3枚のどれか。シードで決まる", () => {
  expect(PICTURE_COUNT).toBeLessThanOrEqual(PICTURES.length);
  for (let seed = 0; seed < 100; seed++) {
    const games = gamesOf(seed);
    expect(games).toEqual(gamesOf(seed));
    for (const g of games) {
      expect(new Set(g.pics).size).toBe(CARDS);
      expect(g.target).toBeGreaterThanOrEqual(0);
      expect(g.target).toBeLessThan(CARDS);
      expect([...finalSpots(g)].sort()).toEqual([0, 1, 2]);
    }
  }
});

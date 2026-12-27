import { expect, test } from "vitest";
import { BLOCK, blockOf, DIGITS, STEPS } from "../src/games/pi/digits";
import { choiceOf } from "../src/games/pi/rules";

test("pi: the digits are right, from the start to the 1000th decimal", () => {
  const all = Array.from({ length: STEPS }, (_, i) => blockOf(i)).join("");
  expect(all).toHaveLength(DIGITS);
  expect(all.slice(0, 50)).toBe("14159265358979323846264338327950288419716939937510");
  // the "Feynman point" (decimals 762-767) and the last ten of the first 1000
  expect(all.slice(761, 767)).toBe("999999");
  expect(all.slice(-10)).toBe("2164201989");
});

test("pi: exactly one of the two choices is right, the same for everyone", () => {
  let left = 0;
  for (let seed = 1; seed <= 30; seed++) {
    for (let step = 0; step < STEPS; step++) {
      const c = choiceOf(seed, step);
      expect(c.options[c.answer]).toBe(blockOf(step));
      expect(c.options[1 - c.answer]).not.toBe(blockOf(step));
      expect(c.options[1 - c.answer]).toMatch(new RegExp(`^\\d{${BLOCK}}$`));
      expect(choiceOf(seed, step)).toEqual(c);
      if (c.answer === 0) left++;
    }
  }
  expect(left / (30 * STEPS)).toBeGreaterThan(0.45);
  expect(left / (30 * STEPS)).toBeLessThan(0.55);
});

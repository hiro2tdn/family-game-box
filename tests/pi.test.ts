import { expect, test } from "vitest";
import { BLOCK, blockOf, DIGITS, STEPS } from "../src/games/pi/digits";
import { choiceOf, rules } from "../src/games/pi/rules";

test("pi: the digits are right, from the start to the 1000th decimal", () => {
  const all = Array.from({ length: STEPS }, (_, i) => blockOf(i)).join("");
  expect(all).toHaveLength(DIGITS);
  expect(all.slice(0, 50)).toBe("14159265358979323846264338327950288419716939937510");
  // the "Feynman point" (decimals 762-767) and the last ten of the first 1000
  expect(all.slice(761, 767)).toBe("999999");
  expect(all.slice(-10)).toBe("2164201989");
});

test("pi: exactly one of the two choices is right, and the other differs in the chosen number of digits", () => {
  let left = 0;
  for (let differ = 1; differ <= BLOCK; differ++) {
    for (let seed = 1; seed <= 10; seed++) {
      for (let step = 0; step < STEPS; step++) {
        const c = choiceOf(seed, step, differ);
        const right = blockOf(step);
        const wrong = c.options[1 - c.answer];
        expect(c.options[c.answer]).toBe(right);
        expect(wrong).toMatch(new RegExp(`^\\d{${BLOCK}}$`));
        expect([...wrong].filter((d, i) => d !== right[i])).toHaveLength(differ);
        if (c.answer === 0) left++;
      }
    }
  }
  expect(left / (BLOCK * 10 * STEPS)).toBeGreaterThan(0.45);
  expect(left / (BLOCK * 10 * STEPS)).toBeLessThan(0.55);
});

test("pi: the setting is kept in the state, and an unknown one becomes the default", () => {
  expect(rules.createInitialState({ option: 3 }, 1, 2, []).option).toBe(3);
  expect(rules.createInitialState({ option: 9 }, 1, 2, []).option).toBe(1);
  expect(rules.createInitialState({}, 1, 2, []).option).toBe(1);
});

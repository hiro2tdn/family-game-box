import { expect, test } from "vitest";
import { blockOf, DIGITS } from "../src/games/pi/digits";
import { choiceOf, rules } from "../src/games/pi/rules";

test("pi: the digits are right, from the start to the 1000th decimal", () => {
  const all = Array.from({ length: DIGITS / 5 }, (_, i) => blockOf(i, 5)).join("");
  expect(Array.from({ length: DIGITS / 10 }, (_, i) => blockOf(i, 10)).join("")).toBe(all);
  expect(all).toHaveLength(DIGITS);
  expect(all.slice(0, 50)).toBe("14159265358979323846264338327950288419716939937510");
  // the "Feynman point" (decimals 762-767) and the last ten of the first 1000
  expect(all.slice(761, 767)).toBe("999999");
  expect(all.slice(-10)).toBe("2164201989");
});

test("pi: exactly one of the two choices is right, and the other differs in the chosen number of digits", () => {
  let left = 0;
  let all = 0;
  for (const size of [5, 10]) {
    for (let differ = 1; differ <= 5; differ++) {
      for (let seed = 1; seed <= 10; seed++) {
        for (let step = 0; step < DIGITS / size; step++) {
          const c = choiceOf(seed, step, size, differ);
          const right = blockOf(step, size);
          const wrong = c.options[1 - c.answer];
          expect(c.options[c.answer]).toBe(right);
          expect(wrong).toMatch(new RegExp(`^\\d{${size}}$`));
          expect([...wrong].filter((d, i) => d !== right[i])).toHaveLength(differ);
          if (c.answer === 0) left++;
          all++;
        }
      }
    }
  }
  expect(left / all).toBeGreaterThan(0.45);
  expect(left / all).toBeLessThan(0.55);
});

test("pi: the settings are kept in the state, and missing or unknown ones become the default", () => {
  expect(rules.createInitialState({ size: 10, differ: 3 }, 1, 2, []).settings).toEqual({ size: 10, differ: 3 });
  expect(rules.createInitialState({ size: 7, differ: 9 }, 1, 2, []).settings).toEqual({ size: 5, differ: 1 });
  expect(rules.createInitialState({}, 1, 2, []).settings).toEqual({ size: 5, differ: 1 });
});

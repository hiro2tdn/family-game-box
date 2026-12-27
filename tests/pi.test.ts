import { expect, test } from "vitest";
import { blockOf, DIGITS } from "../src/games/pi/digits";
import { choiceOf } from "../src/games/pi/pick";
import { isVoice, rules, type PiOptions, type PiState } from "../src/games/pi/rules";
import { mixSeed } from "../src/platform/random";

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

const settingsFor = (o: PiOptions) => {
  const s = rules.createInitialState(o, 1, 2, []);
  return isVoice(s) ? null : s.settings;
};

test("pi: the settings are kept in the state, and missing or unknown ones become the default", () => {
  expect(settingsFor({ size: 10, differ: 3 })).toEqual({ size: 10, differ: 3 });
  expect(settingsFor({ size: 7, differ: 9 })).toEqual({ size: 5, differ: 1 });
  expect(settingsFor({})).toEqual({ size: 5, differ: 1 });
});

test("pi: the way of answering decides the game; missing or unknown is choosing from two", () => {
  expect(isVoice(rules.createInitialState({ mode: "voice", size: 10, differ: 3 }, 1, 2, []))).toBe(true);
  for (const o of [{}, { mode: "pick" }, { mode: "x" }, null]) expect(isVoice(rules.createInitialState(o as PiOptions, 1, 2, []))).toBe(false);
});

// tests/games.test.ts only plays the default options
test("pi: saying it aloud can be played to the end by 1 to 4 players", () => {
  for (let players = 1; players <= 4; players++) {
    for (let seed = 1; seed <= 20; seed++) {
      let s: PiState = rules.createInitialState({ mode: "voice" }, seed, players, []);
      for (let step = 0; !rules.getResult(s); step++) {
        expect(step).toBeLessThan(2000);
        const actors = rules.getActors!(s);
        const p = actors[step % actors.length];
        const a = rules.cpuAction!(s, p, mixSeed(seed, step), 1);
        // someone whose run is over can do nothing more
        for (let q = 0; q < players; q++) if (!actors.includes(q)) expect(rules.applyAction(s, a, q).ok).toBe(false);
        const r = rules.applyAction(s, a, p);
        if (!r.ok) throw new Error(r.reason);
        expect(JSON.parse(JSON.stringify(r.state))).toEqual(r.state);
        s = r.state;
      }
      expect(rules.getActors!(s)).toEqual([]);
    }
  }
});

test("pi: an action of the other way of answering is refused", () => {
  const voice = rules.createInitialState({ mode: "voice" }, 1, 2, []);
  const pick = rules.createInitialState({}, 1, 2, []);
  expect(rules.applyAction(voice, { type: "score", value: 5 }, 0).ok).toBe(false);
  expect(rules.applyAction(pick, { type: "say", to: 5, wrong: null, misses: 0, typed: false }, 0).ok).toBe(false);
});

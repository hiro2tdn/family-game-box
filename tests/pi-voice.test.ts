import { expect, test, vi } from "vitest";
import { loadBest, saveBest } from "../src/games/pi/best";
import { digitsIn, judge, judgeAll } from "../src/games/pi/hear";
import { MISSES, voiceRules as rules, type PiVoiceState } from "../src/games/pi/voice";

test("pi voice: reads digits in every form speech recognition may write them", () => {
  for (const t of ["14159", "1 4 1 5 9", "１４１５９", "一四一五九", "いちよんいちごきゅう", "イチ ヨン イチ ゴー キュー", "いち、よん、いち、ご、く", "1万4159", "141-59", "十四 15 9", "えーと 14 位置 後 9"]) {
    expect(digitsIn(t), t).toBe("14159");
  }
  expect(digitsIn("3.14")).toBe("314");
  expect(digitsIn("さんてんいちよん")).toBe("314");
  expect(digitsIn("しちはちゼロ")).toBe("780");
  expect(digitsIn("二十六")).toBe("26");
  expect(digitsIn("二十")).toBe("20");
  expect(digitsIn("こんにちは")).toMatch(/\?/);
  expect(digitsIn("")).toBe("");
});

test("pi voice: goes on as far as the digits are right, and finds the wrong one", () => {
  expect(judge(0, "14159")).toEqual({ reach: 5, wrong: null });
  expect(judge(0, "14158")).toEqual({ reach: 4, wrong: "8" });
  expect(judge(5, "26535")).toEqual({ reach: 10, wrong: null });
  expect(judge(5, "7")).toEqual({ reach: 5, wrong: "7" });
  expect(judge(5, "")).toEqual({ reach: 5, wrong: null });
});

test("pi voice: starting from 3.14 or from a little before is fine", () => {
  expect(judge(0, "3.1415")).toEqual({ reach: 4, wrong: null });
  expect(judge(0, "3")).toEqual({ reach: 0, wrong: null });
  expect(judge(5, "3.1415926")).toEqual({ reach: 7, wrong: null });
  expect(judge(5, "15926")).toEqual({ reach: 7, wrong: null });
  expect(judge(5, "159")).toEqual({ reach: 5, wrong: null });
  expect(judge(5, "1592 8")).toEqual({ reach: 6, wrong: "8" });
  // one or two digits that happen to be right earlier are not a repeat
  expect(judge(5, "14")).toEqual({ reach: 5, wrong: "1" });
});

test("pi voice: a part that could not be read is not counted as a mistake", () => {
  expect(judge(0, "1415 ほげ 65")).toEqual({ reach: 4, wrong: null });
  expect(judge(0, "1415 ほげ 92")).toEqual({ reach: 6, wrong: null });
});

test("pi voice: the best of the candidates is used, and progress is never taken back", () => {
  expect(judgeAll(0, ["14158", "14159"])).toEqual({ reach: 5, wrong: null });
  expect(judgeAll(0, ["17"], 4)).toEqual({ reach: 4, wrong: null });
  expect(judgeAll(0, ["17", "18"])).toEqual({ reach: 1, wrong: "7" });
  expect(judgeAll(3, [])).toEqual({ reach: 3, wrong: null });
});

const say = (s: PiVoiceState, p: number, to: number, wrong: string | null = null) => {
  const r = rules.applyAction(s, { type: "say", to, wrong, misses: s.runs[p].misses + (wrong === null ? 0 : 1) }, p);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};
/** goes to the given decimal, then makes mistakes until the run ends */
const finish = (s: PiVoiceState, p: number, to: number) => {
  for (let i = 0; i < MISSES; i++) s = say(s, p, to, "0");
  return s;
};

test("pi voice: everyone recites at the same time; a run ends at the third mistake, and the most decimals win", () => {
  let s = rules.createInitialState(1, 2, ["A", "B"]);
  expect(rules.getActors(s)).toEqual([0, 1]);
  s = say(s, 1, 7);
  s = say(s, 0, 10);
  s = say(s, 1, 8, "0");
  for (let i = 1; i <= MISSES; i++) s = say(s, 0, 10 + i, "0");
  // A is done; B goes on from where they were
  expect(rules.getActors(s)).toEqual([1]);
  expect(rules.getResult(s)).toBeNull();
  expect(rules.applyAction(s, { type: "say", to: 20, wrong: null, misses: MISSES }, 0).ok).toBe(false);
  expect(s.runs[1]).toEqual({ reach: 8, misses: 1 });
  s = say(s, 1, 20, "0");
  s = say(s, 1, 20, "1");
  expect(s.runs.map((r) => r.reach)).toEqual([13, 20]);
  expect(rules.getActors(s)).toEqual([]);
  expect(rules.getResult(s)!.winner).toBe(1);
});

test("pi voice: can't go back or past the end", () => {
  const s = say(rules.createInitialState(1, 2, []), 0, 10);
  for (const to of [9, 1001, 10.5]) expect(rules.applyAction(s, { type: "say", to, wrong: null, misses: 0 }, 0).ok).toBe(false);
});

test("pi voice: the same wrong digit twice counts twice, but the same action sent again does not", () => {
  const s = rules.createInitialState(1, 1, []);
  const miss = (misses: number) => ({ type: "say" as const, to: 0, wrong: "0", misses });
  expect(miss(1)).not.toEqual(miss(2));
  const once = rules.applyAction(s, miss(1), 0);
  if (!once.ok) throw new Error(once.reason);
  expect(rules.applyAction(once.state, miss(1), 0).ok).toBe(false);
  expect(rules.applyAction(once.state, miss(2), 0)).toMatchObject({ ok: true, state: { runs: [{ misses: 2 }] } });
});

test("pi voice: alone there is one seat, and the result is only the record", () => {
  let s = rules.createInitialState(1, 1, ["A"]);
  expect(s.players).toBe(1);
  s = finish(s, 0, 12);
  expect(rules.getResult(s)).toMatchObject({ winner: null, details: ["A　12桁"] });
});

test("pi voice: the phone keeps one personal best, for voice and buttons alike", () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  try {
    expect(loadBest()).toBe(0);
    saveBest(12);
    saveBest(5);
    expect(loadBest()).toBe(12);
    // 前に声とボタンで分けて覚えていた記録は、多い方が残る
    kept.forEach((_, k) => kept.set(k, '{"voice":12,"typed":30}'));
    saveBest(20);
    expect(loadBest()).toBe(30);
    saveBest(31);
    expect(loadBest()).toBe(31);
    // こわれたデータは、記録なしとして扱う
    kept.forEach((_, k) => kept.set(k, '{"voice":"99","typed":100000}'));
    expect(loadBest()).toBe(0);
    kept.forEach((_, k) => kept.set(k, "{"));
    expect(loadBest()).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

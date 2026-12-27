import { expect, test } from "vitest";
import { digitsIn, judge, judgeAll } from "../src/games/pivoice/hear";
import { bestOf, MISSES, rules, runsOf, seatOf, type PiVoiceState } from "../src/games/pivoice/rules";

test("pivoice: reads digits in every form speech recognition may write them", () => {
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

test("pivoice: goes on as far as the digits are right, and finds the wrong one", () => {
  expect(judge(0, "14159")).toEqual({ reach: 5, wrong: null });
  expect(judge(0, "14158")).toEqual({ reach: 4, wrong: "8" });
  expect(judge(5, "26535")).toEqual({ reach: 10, wrong: null });
  expect(judge(5, "7")).toEqual({ reach: 5, wrong: "7" });
  expect(judge(5, "")).toEqual({ reach: 5, wrong: null });
});

test("pivoice: starting from 3.14 or from a little before is fine", () => {
  expect(judge(0, "3.1415")).toEqual({ reach: 4, wrong: null });
  expect(judge(0, "3")).toEqual({ reach: 0, wrong: null });
  expect(judge(5, "3.1415926")).toEqual({ reach: 7, wrong: null });
  expect(judge(5, "15926")).toEqual({ reach: 7, wrong: null });
  expect(judge(5, "159")).toEqual({ reach: 5, wrong: null });
  expect(judge(5, "1592 8")).toEqual({ reach: 6, wrong: "8" });
  // one or two digits that happen to be right earlier are not a repeat
  expect(judge(5, "14")).toEqual({ reach: 5, wrong: "1" });
});

test("pivoice: a part that could not be read is not counted as a mistake", () => {
  expect(judge(0, "1415 ほげ 65")).toEqual({ reach: 4, wrong: null });
  expect(judge(0, "1415 ほげ 92")).toEqual({ reach: 6, wrong: null });
});

test("pivoice: the best of the candidates is used, and progress is never taken back", () => {
  expect(judgeAll(0, ["14158", "14159"])).toEqual({ reach: 5, wrong: null });
  expect(judgeAll(0, ["17"], 4)).toEqual({ reach: 4, wrong: null });
  expect(judgeAll(0, ["17", "18"])).toEqual({ reach: 1, wrong: "7" });
  expect(judgeAll(3, [])).toEqual({ reach: 3, wrong: null });
});

const say = (s: PiVoiceState, to: number, wrong: string | null = null, stop = false) => {
  const r = rules.applyAction(s, { type: "say", to, wrong, typed: false, stop }, s.turn);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

test("pivoice: a run ends at the third mistake or by stopping; the second lap goes the other way; the better run counts", () => {
  expect(Array.from({ length: 6 }, (_, n) => seatOf(3, n))).toEqual([0, 1, 2, 2, 1, 0]);
  let s = rules.createInitialState({}, 1, 2, ["A", "B"]);
  s = say(s, 10);
  for (let i = 1; i < MISSES; i++) s = say(s, 10 + i, "0");
  expect(s.turn).toBe(0);
  s = say(s, 15, "0");
  expect(s.turn).toBe(1);
  expect(s.reach).toBe(0);
  s = say(s, 20, null, true);
  expect(s.turn).toBe(1);
  s = say(s, 5, null, true);
  expect(s.turn).toBe(0);
  s = say(s, 30, null, true);
  expect(runsOf(s, 0).map((r) => r.reach)).toEqual([15, 30]);
  expect(bestOf(s, 1)!.reach).toBe(20);
  expect(rules.getResult(s)!.winner).toBe(0);
});

test("pivoice: can't go back or past the end", () => {
  const s = say(rules.createInitialState({}, 1, 2, []), 10);
  for (const to of [9, 1001, 10.5]) expect(rules.applyAction(s, { type: "say", to, wrong: null, typed: false, stop: false }, 0).ok).toBe(false);
});

test("pivoice: alone there is one seat, and the result is only the record", () => {
  let s = rules.createInitialState({}, 1, 1, ["A"]);
  expect(s.players).toBe(1);
  s = say(say(s, 12, null, true), 8, null, true);
  expect(rules.getResult(s)).toMatchObject({ winner: null, details: ["A　12桁"] });
});

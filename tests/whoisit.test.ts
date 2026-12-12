import { expect, test } from "vitest";
import { ANIMALS, CAST, candidates, matches, QUESTIONS, rules, type WhoState } from "../src/games/whoisit/rules";

const start = (seed = 1) => {
  let s = rules.createInitialState({}, seed, 2, ["A", "B"]) as WhoState;
  s = (rules.applyAction(s, { type: "choose", who: 0 }, 0) as { state: WhoState }).state;
  return (rules.applyAction(s, { type: "choose", who: 1 }, 1) as { state: WhoState }).state;
};
const play = (s: WhoState, a: Parameters<typeof rules.applyAction>[1], p: number) => {
  const r = rules.applyAction(s, a, p);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

test("20人、どの動物も4人ずつ。同じ見た目の子はいない", () => {
  const s = rules.createInitialState({}, 5, 2, []);
  expect(s.cast.length).toBe(CAST);
  ANIMALS.forEach((_, a) => expect(s.cast.filter((w) => w.animal === a).length).toBe(4));
  expect(new Set(s.cast.map((w) => `${w.animal}-${w.color}-${w.item}`)).size).toBe(CAST);
});

test("2人が選ぶまで質問できない。質問の答えで、合わない子が消える", () => {
  const s0 = rules.createInitialState({}, 1, 2, []);
  expect(rules.applyAction(s0, { type: "ask", q: QUESTIONS[0] }, 0).ok).toBe(false);
  const s = start();
  const q = QUESTIONS.find((q) => matches(s.cast[1], q))!;
  const t = play(s, { type: "ask", q }, 0);
  expect(t.asked[0][0].yes).toBe(true);
  expect(candidates(t, 0).every((i) => matches(t.cast[i], q))).toBe(true);
  expect(rules.getTurn(t)).toBe(1);
});

test("はずれたら負け。先の人が当てたら、あとの人の最後の1回で決まる", () => {
  const s = start();
  expect(rules.getResult(play(s, { type: "guess", who: 2 }, 0))?.winner).toBe(1);
  const a = play(s, { type: "guess", who: 1 }, 0);
  expect(a.winner).toBeNull();
  expect(rules.getResult(play(a, { type: "guess", who: 0 }, 1))?.winner).toBeNull(); // 引き分け
  expect(rules.getResult(play(a, { type: "ask", q: QUESTIONS[0] }, 1))?.winner).toBe(0);
});

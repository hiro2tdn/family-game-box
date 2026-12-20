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

test("20人、どの動物も5人ずつ。同じ見た目の子はいない", () => {
  const s = rules.createInitialState({}, 5, 2, []);
  expect(s.cast.length).toBe(CAST);
  ANIMALS.forEach((_, a) => expect(s.cast.filter((w) => w.animal === a).length).toBe(5));
  expect(new Set(s.cast.map((w) => `${w.animal}-${w.color}-${w.item}`)).size).toBe(CAST);
});

test("2人が選ぶまで質問できない。2人の質問がそろうと答えが出て、合わない子が消える", () => {
  const s0 = rules.createInitialState({}, 1, 2, []);
  expect(rules.applyAction(s0, { type: "ask", q: QUESTIONS[0], round: 0 }, 0).ok).toBe(false);
  const s = start();
  const q = QUESTIONS.find((q) => matches(s.cast[1], q))!;
  const t = play(s, { type: "ask", q, round: 0 }, 0);
  // 片方だけでは答えが出ない（相手の操作はサーバーが預かる）
  expect(t.asked[0].length).toBe(0);
  expect(rules.secretChoices?.(t)).toBe(true);
  expect(rules.getActors?.(t)).toEqual([1]);
  expect(rules.applyAction(t, { type: "ask", q, round: 0 }, 0).ok).toBe(false);
  // 相手からは、選んだことしかわからない
  expect(rules.view!(t, 1).picks[0]).not.toEqual(t.picks[0]);
  const u = play(t, { type: "ask", q: QUESTIONS[1], round: 0 }, 1);
  expect(u.round).toBe(1);
  expect(u.asked[0][0].yes).toBe(true);
  expect(u.asked[1].length).toBe(1);
  expect(candidates(u, 0).every((i) => matches(u.cast[i], q))).toBe(true);
  expect(rules.getActors?.(u)).toEqual([0, 1]);
  // 古いラウンドの操作と、同じ質問はできない
  expect(rules.applyAction(u, { type: "ask", q: QUESTIONS[2], round: 0 }, 0).ok).toBe(false);
  expect(rules.applyAction(u, { type: "ask", q, round: 1 }, 0).ok).toBe(false);
});

test("当てたら勝ち。はずれても負けにならず、その子が消えるだけ。同じラウンドに2人とも当てたら引き分け", () => {
  const s = start();
  const ask = { type: "ask" as const, q: QUESTIONS[0], round: 0 };
  // 席0の子は0、席1の子は1
  const miss = play(play(s, { type: "guess", who: 2, round: 0 }, 0), ask, 1);
  expect(miss.winner).toBeNull();
  expect(candidates(miss, 0)).not.toContain(2);
  expect(rules.applyAction(miss, { type: "guess", who: 2, round: 1 }, 0).ok).toBe(false);
  expect(rules.getResult(play(play(s, { type: "guess", who: 1, round: 0 }, 0), ask, 1))?.winner).toBe(0);
  expect(rules.getResult(play(play(s, { type: "guess", who: 1, round: 0 }, 0), { type: "guess", who: 3, round: 0 }, 1))?.winner).toBe(0);
  const draw = play(play(s, { type: "guess", who: 1, round: 0 }, 0), { type: "guess", who: 0, round: 0 }, 1);
  expect(draw.winner).toBe(-1);
  expect(rules.getResult(draw)?.winner).toBeNull();
  expect(play(play(s, { type: "guess", who: 2, round: 0 }, 0), { type: "guess", who: 3, round: 0 }, 1).winner).toBeNull();
});

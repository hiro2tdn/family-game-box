import { expect, test } from "vitest";
import { DEAL, ROUNDS, rules, totalCards, type SilentState } from "../src/games/silent/rules";

const play = (s: SilentState, a: Parameters<typeof rules.applyAction>[1], p: number) => {
  const r = rules.applyAction(s, a, p);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};
const started = () => {
  let s = rules.createInitialState({}, 3, 2, ["A", "B"]) as SilentState;
  expect(rules.getActors!(s)).toEqual([0, 1]);
  expect(rules.applyAction(s, { type: "play", card: s.hands[0][0] }, 0).ok).toBe(false); // みんなの準備OK の前は出せない
  s = play(s, { type: "ready" }, 0);
  return play(s, { type: "ready" }, 1);
};

test("一番小さいカードだけ出せる。小さい順なら成功", () => {
  const s = { ...started(), hands: [[10, 40], [20, 30]] };
  expect(rules.applyAction(s, { type: "play", card: 40 }, 0).ok).toBe(false);
  let t = play(s, { type: "play", card: 10 }, 0);
  t = play(t, { type: "play", card: 20 }, 1);
  expect(t.good).toBe(2);
  expect(t.miss).toBe(0);
  expect(t.top).toBe(20);
});

test("出したカードより小さいカードを持っていた人がいたらミス。そのカードは捨てる", () => {
  const s = { ...started(), hands: [[10, 40], [20, 30]] };
  const t = play(s, { type: "play", card: 20 }, 1);
  expect(t.miss).toBe(1);
  expect(t.hands[0]).toEqual([40]);
  expect(t.last?.lost).toEqual([{ seat: 0, cards: [10] }]);
});

test("全部出したら次のラウンド（また準備OK）。5ラウンドで終わり、8割でクリア", () => {
  let s = started();
  expect(s.hands[0].length).toBe(DEAL[2][0]);
  for (let k = 0; k < 1000 && s.phase !== "over"; k++) {
    if (s.phase === "ready") {
      s = play(s, { type: "ready" }, 0);
      s = play(s, { type: "ready" }, 1);
      continue;
    }
    // いつも、みんなの中で一番小さいカードを持っている人が出す
    const p = s.hands[0].length && (!s.hands[1].length || s.hands[0][0] < s.hands[1][0]) ? 0 : 1;
    s = play(s, { type: "play", card: s.hands[p][0] }, p);
  }
  expect(s.round).toBe(ROUNDS);
  expect(s.good).toBe(totalCards(2));
  expect(rules.getResult(s)?.winners).toEqual([0, 1]);
});

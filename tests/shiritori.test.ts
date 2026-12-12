import { expect, test } from "vitest";
import { exactFit, fits, POOL, rules, type ShiritoriState } from "../src/games/shiritori/rules";

const idx = (w: string) => {
  const i = POOL.indexOf(w);
  if (i < 0) throw new Error(w);
  return i;
};
/** 2人、今の言葉と手札を決めた状態 */
const make = (word: string, hands: string[][], deck: string[] = []): ShiritoriState => ({
  ...rules.createInitialState({}, 1, 2, ["A", "B"]),
  word,
  hands: hands.map((h) => h.map(idx)),
  deck: deck.map(idx),
});

test("同じ行か同じ段で始まる言葉がつながる。点々は気にしない", () => {
  expect(fits("すいか", "こま")).toBe(true); // か行
  expect(fits("すいか", "あり")).toBe(true); // あ段
  expect(fits("すいか", "ぶどう")).toBe(false);
  expect(fits("ぶどう", "うし")).toBe(true);
  expect(exactFit("すいか", "かめ")).toBe(true);
  expect(exactFit("すいか", "がっこう")).toBe(exactFit("すいか", "かめ")); // 点々は同じ字
});

test("ぴったりならもう1枚。行・段だけなら次の人へ", () => {
  const s = make("すいか", [["かめ", "めだか", "ぶどう"], ["いぬ"]]);
  const a = rules.applyAction(s, { type: "play", card: idx("かめ") }, 0) as { ok: true; state: ShiritoriState };
  expect(a.ok).toBe(true);
  expect(a.state.again).toBe(true);
  expect(rules.getTurn(a.state)).toBe(0);
  const b = rules.applyAction(a.state, { type: "play", card: idx("めだか") }, 0) as { ok: true; state: ShiritoriState };
  expect(b.state.again).toBe(true); // め→め もぴったり
  const c = rules.applyAction(b.state, { type: "end" }, 0) as { ok: true; state: ShiritoriState };
  expect(rules.getTurn(c.state)).toBe(1);
});

test("出せるカードがあるときは引けない。出せないときは1枚引く", () => {
  const s = make("すいか", [["こま"], ["いぬ"]], ["ぶどう", "うし"]);
  expect(rules.applyAction(s, { type: "draw" }, 0).ok).toBe(false);
  const t = make("すいか", [["ぶどう"], ["いぬ"]], ["うし", "とり"]);
  const r = rules.applyAction(t, { type: "draw" }, 0) as { ok: true; state: ShiritoriState };
  expect(r.state.hands[0].length).toBe(2);
  expect(rules.getTurn(r.state)).toBe(1);
});

test("出し切った人が出ても、その周の最後の人まで続ける", () => {
  const s = make("すいか", [["こま"], ["まど", "いぬ"]]);
  const a = rules.applyAction(s, { type: "play", card: idx("こま") }, 0) as { ok: true; state: ShiritoriState };
  expect(a.state.over).toBe(false);
  expect(rules.getTurn(a.state)).toBe(1);
  const b = rules.applyAction(a.state, { type: "play", card: idx("まど") }, 1) as { ok: true; state: ShiritoriState };
  expect(b.state.again).toBe(true); // ま→ま ぴったり
  const c = rules.applyAction(b.state, { type: "end" }, 1) as { ok: true; state: ShiritoriState };
  expect(c.state.over).toBe(true);
  expect(rules.getResult(c.state)?.winner).toBe(0);
});

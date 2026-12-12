import { expect, test } from "vitest";
import { G, layoutSea, rules, type ShipsState } from "../src/games/battleship/rules";

const start = () => rules.createInitialState({}, 1, 2, ["A", "B"]) as ShipsState;
const fleet = [
  { at: 0, flat: true },
  { at: G.cols * 2, flat: true },
  { at: G.cols * 4, flat: false },
];

test("船は自分で置く：はみ出し・重なり・数の違いは置けない", () => {
  expect(layoutSea(fleet)).not.toBeNull();
  expect(layoutSea([{ at: G.cols - 2, flat: true }, fleet[1], fleet[2]])).toBeNull(); // 3マスが右にはみ出す
  expect(layoutSea([fleet[0], { at: 1, flat: false }, fleet[2]])).toBeNull(); // 重なる
  expect(layoutSea(fleet.slice(0, 2))).toBeNull();
  expect(layoutSea([fleet[0], fleet[1], { at: G.cols * (G.rows - 1), flat: false }])).toBeNull(); // 下にはみ出す
});

test("みんなが置くまでうてない。置いたあとは、置いた場所に船がある", () => {
  let s = start();
  expect(rules.getActors!(s)).toEqual([0, 1]);
  expect(rules.applyAction(s, { type: "shoot", target: 1, at: 0 }, 0).ok).toBe(false);
  const r0 = rules.applyAction(s, { type: "place", ships: fleet }, 0);
  expect(r0.ok).toBe(true);
  s = (r0 as { state: ShipsState }).state;
  expect(rules.applyAction(s, { type: "place", ships: fleet }, 0).ok).toBe(false); // 2回は置けない
  expect(rules.getActors!(s)).toEqual([1]);
  s = (rules.applyAction(s, { type: "place", ships: fleet }, 1) as { state: ShipsState }).state;
  expect(rules.getTurn(s)).toBe(0);
  const hit = rules.applyAction(s, { type: "shoot", target: 1, at: 0 }, 0) as { ok: true; state: ShipsState };
  expect(hit.state.last?.hit).toBe(true);
  expect(hit.state.turn).toBe(0); // 当たったらもう1回
  const miss = rules.applyAction(hit.state, { type: "shoot", target: 1, at: 5 }, 0) as { ok: true; state: ShipsState };
  expect(miss.state.last?.hit).toBe(false);
  expect(miss.state.turn).toBe(1);
});

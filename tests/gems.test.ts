import assert from "node:assert/strict";
import { test } from "vitest";
import { CENTER, makeGems, rules, SIZE } from "../src/games/gems/rules";
import { seededRandom } from "../src/platform/random";

const pick = (value: number) => ({ type: "pick" as const, value });

test("宝石は真ん中を中心に4方向同じ並び（16個）", () => {
  const g = makeGems(seededRandom(3));
  assert.equal(g.filter((x) => x > 0).length, 16);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    assert.equal(g[c * SIZE + (SIZE - 1 - r)], g[i]);
  }
  assert.equal(g[CENTER], 0);
});

test("1人だけ着いたら取れる。同じ宝石に2人着いたら、だれも取れない", () => {
  let s = rules.createInitialState({}, 1, 2, []);
  const gem = CENTER - 1;
  s = { ...s, extra: { ...s.extra, gems: s.extra.gems.map((_g, i) => (i === gem ? 3 : i === CENTER + 1 ? 2 : 0)) } };
  // 2人とも左の宝石へ：ぶつかる
  let r = rules.applyAction(s, pick(gem), 0);
  assert.ok(r.ok);
  if (!r.ok) return;
  r = rules.applyAction(r.state, pick(gem), 1);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.state.scores, [0, 0]);
  assert.equal(r.state.extra.gems[gem], 3, "宝石は残る");
  // 席1がとどまり、席0は… 席1だけが宝石のマスに残る → 席1のもの
  let t = rules.applyAction(r.state, pick(CENTER), 0);
  assert.ok(t.ok);
  if (!t.ok) return;
  t = rules.applyAction(t.state, pick(gem), 1);
  assert.ok(t.ok);
  if (!t.ok) return;
  assert.deepEqual(t.state.scores, [0, 3]);
  assert.equal(t.state.extra.gems[gem], 0);
  assert.equal(rules.applyAction(t.state, pick(CENTER + 2), 0).ok, false, "2マス先へは動けない");
});

/**
 * 言葉なぞり：なぞり方の決まり、点、入れかわる文字、3つの言葉
 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { findable, MIN_WORDS, pathOf, sideOf, SIZES, pointsOf, rules, validPath, type NazoriState } from "../src/games/nazori/rules";
import { DICTS, LANGS } from "../src/games/nazori/words";

const ok = (r: ReturnType<typeof rules.applyAction>): NazoriState => {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

for (const lang of LANGS) for (const size of SIZES) {
  test(`${lang} ${size}×${size}：なぞった言葉の文字の数が点になり、なぞったマスは別の文字に変わる`, () => {
    let s = rules.createInitialState({ lang, size }, 5, 2, []);
    assert.equal(s.lang, lang);
    assert.equal(sideOf(s.grid), size);
    for (let k = 0; k < 6; k++) {
      const words = findable(lang, s.grid, s.found);
      assert.ok(words.length >= MIN_WORDS, "見つけられる言葉がいつもある");
      const w = words[0];
      const cells = pathOf(s.grid, w)!;
      const before = s.grid;
      s = ok(rules.applyAction(s, { type: "trace", cells }, k % 2));
      assert.equal(s.found[s.found.length - 1].word, w);
      for (const c of cells) assert.notEqual(s.grid[c], before[c], "前と同じ文字にはならない");
      assert.deepEqual(s.changed, cells);
      assert.equal(rules.applyAction(s, { type: "trace", cells: pathOf(s.grid, w) ?? cells }, 0).ok, false, "同じ言葉は1回だけ");
    }
    const pts = [0, 1].map((p) => s.found.filter((f) => f.seat === p).reduce((a, f) => a + [...f.word].length, 0));
    assert.equal(pointsOf(s).join(), pts.join());
    assert.ok(rules.getResult({ ...s, done: [true, true] }));
  });
}

test("となり合わないマス・同じマス・言葉でない並びはだめ", () => {
  assert.equal(validPath([0, 2], 2, 5), false);
  assert.equal(validPath([0, 1, 0], 2, 5), false);
  assert.equal(validPath([0, 1, 6, 11], 2, 5), true, "上下左右はよい");
  assert.equal(validPath([0, 6], 2, 5), false, "ななめはだめ");
  assert.equal(validPath([4, 5], 2, 5), false, "行の端から次の行の頭へは、となりではない");
  assert.equal(validPath([0, 1], 3, 5), false, "英語は3文字から");
  const s = rules.createInitialState({ lang: "ja", size: 5 }, 1, 2, []);
  const grid = s.grid.map(() => "ん");
  assert.equal(rules.applyAction({ ...s, grid }, { type: "trace", cells: [0, 1] }, 0).ok, false);
});

test("英語・中国語の言葉には日本語訳がある。おかしな設定はひらがな", () => {
  for (const lang of ["en", "zh"] as const) for (const w of DICTS[lang].words) assert.ok(DICTS[lang].meaning.get(w), `${w} の訳`);
  const odd = rules.createInitialState({ lang: "xx", size: 99 } as never, 1, 2, []);
  assert.equal(odd.lang, "ja");
  assert.equal(sideOf(odd.grid), 6);
});

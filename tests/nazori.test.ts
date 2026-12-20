/**
 * 言葉なぞり：なぞり方の決まり、点、入れかわる文字、3つの言葉
 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { findable, MIN_WORDS, pathOf, TIME, sideOf, SIZES, pointsOf, rules, validPath, type NazoriState } from "../src/games/nazori/rules";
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
      assert.ok(words.length >= 1, "取れる言葉がいつもある（なくなったら新しい盤）");
      const w = words[0];
      const cells = pathOf(s.grid, w)!;
      const before = s.grid;
      const boardsBefore = s.boards;
      s = ok(rules.applyAction(s, { type: "trace", cells }, k % 2));
      assert.equal(s.found[s.found.length - 1].word, w);
      if (s.boards === boardsBefore) {
        for (const c of cells) assert.notEqual(s.grid[c], before[c], "前と同じ文字にはならない");
        assert.deepEqual(s.changed, cells);
        for (const c of s.grid.keys()) if (!cells.includes(c)) assert.equal(s.grid[c], before[c], "ほかのマスは変わらない");
      } else assert.equal(s.changed.length, s.grid.length, "新しい盤はみんな変わる");
      const again = pathOf(s.grid, w);
      if (again) assert.equal(rules.applyAction(s, { type: "trace", cells: again }, 0).ok, false, "同じ言葉は1回だけ");
    }
    const pts = [0, 1].map((p) => s.found.filter((f) => f.seat === p).reduce((a, f) => a + [...f.word].length, 0));
    assert.equal(pointsOf(s).join(), pts.join());
    assert.ok(rules.getResult({ ...s, done: [true, true] }));
  });
}

test("取れる言葉がなくなったら新しい盤になり、新しい盤には言葉が何個もある", () => {
  for (const lang of LANGS) {
    let s = rules.createInitialState({ lang, size: 8 }, 11, 2, []);
    assert.ok(findable(lang, s.grid, s.found).length >= MIN_WORDS);
    for (let k = 0; k < 150; k++) {
      const words = findable(lang, s.grid, s.found);
      assert.ok(words.length >= 1);
      const boards = s.boards;
      s = ok(rules.applyAction(s, { type: "trace", cells: pathOf(s.grid, words[0])! }, 0));
      if (s.boards > boards) assert.ok(findable(lang, s.grid, s.found).length >= MIN_WORDS, "新しい盤");
    }
    assert.ok(s.boards >= 1, `${lang}：150個取るうちに新しい盤になる`);
  }
});

test("となり合わないマス・同じマスはだめ。言葉でない並びはお手付き", () => {
  assert.equal(validPath([0, 2], 2, 5), false);
  assert.equal(validPath([0, 1, 0], 2, 5), false);
  assert.equal(validPath([0, 1, 6, 11], 2, 5), true, "上下左右はよい");
  assert.equal(validPath([0, 6], 2, 5), false, "ななめはだめ");
  assert.equal(validPath([4, 5], 2, 5), false, "行の端から次の行の頭へは、となりではない");
  assert.equal(validPath([0, 1], 3, 5), false, "英語は3文字から");
  const s = rules.createInitialState({ lang: "ja", size: 8 }, 1, 2, []);
  const grid = s.grid.map(() => "ん");
  const r = rules.applyAction({ ...s, grid }, { type: "trace", cells: [0, 1] }, 0);
  assert.ok(r.ok && r.state.found.length === 0 && r.state.misses[0] === 1, "言葉でない並びはお手付き");
});

test("英語・中国語の言葉には日本語訳がある。おかしな設定はひらがな", () => {
  for (const lang of ["en", "zh"] as const) for (const w of DICTS[lang].words) assert.ok(DICTS[lang].meaning.get(w), `${w} の訳`);
  const odd = rules.createInitialState({ lang: "xx", size: 99 } as never, 1, 2, []);
  assert.equal(odd.lang, "ja");
  assert.equal(sideOf(odd.grid), 8);
});

test("ひらがなは色の言葉（くろ・しろ・あか…）も見つけられる", () => {
  for (const w of ["くろ", "しろ", "あか", "あお", "きいろ", "みどり"]) assert.ok(DICTS.ja.words.includes(w), w);
});

test("CPU は1秒（tick）に1回だけ考え、人が取る言葉がなくならない", () => {
  for (const level of [0, 1, 2] as const) {
    let s = rules.createInitialState({ lang: "ja", size: 8 }, 3, 2, []);
    // 席0は人、席1は CPU。サーバーと同じく、人の操作のあと CPU が操作できるかぎり続けて指す
    const cpuTurns = (step: number) => {
      for (let k = 0; rules.getActors!(s).includes(1); k++) {
        assert.ok(k < 5, "1秒のうちに何回も動かない");
        s = ok(rules.applyAction(s, rules.cpuAction!(s, 1, step * 10 + k, level), 1));
      }
    };
    cpuTurns(0);
    for (let t = 1; t <= TIME; t++) {
      const before = s.found.length;
      s = ok(rules.applyAction(s, { type: "tick", t }, 0));
      cpuTurns(t);
      assert.ok(s.found.length - before <= 1, "CPU が1秒に取るのは1つまで");
      assert.ok(findable("ja", s.grid, s.found).length >= 1, "人が取れる言葉が残っている");
    }
    const cpu = s.found.filter((f) => f.seat === 1).length;
    assert.ok(cpu >= 2 && cpu <= 30, `強さ${level}：${cpu}個`);
    s = ok(rules.applyAction(s, { type: "stop" }, 0));
    if (!rules.getResult(s)) s = ok(rules.applyAction(s, rules.cpuAction!(s, 1, 999, level), 1));
    assert.ok(rules.getResult(s), "人が終わると CPU も終わる");
  }
});

test("リストにない言葉をなぞるとお手付きで−1点（盤はそのまま）。もう見つかっている言葉は引かない", () => {
  let s = rules.createInitialState({ lang: "ja", size: 6 }, 7, 2, []);
  const n = sideOf(s.grid);
  // となり合う2マスで、言葉にならない並びを探す
  let cells: number[] = [];
  for (let i = 0; i < s.grid.length && !cells.length; i++) {
    for (const j of [i + 1, i + n]) {
      if (validPath([i, j], 2, n) && !DICTS.ja.words.includes(s.grid[i] + s.grid[j])) cells = [i, j];
      if (cells.length) break;
    }
  }
  assert.ok(cells.length);
  const grid = s.grid;
  s = ok(rules.applyAction(s, { type: "trace", cells }, 1));
  assert.deepEqual(s.misses, [0, 1]);
  assert.deepEqual(s.grid, grid);
  assert.deepEqual(pointsOf(s), [0, -1]);
  const w = findable("ja", s.grid, s.found)[0];
  s = ok(rules.applyAction(s, { type: "trace", cells: pathOf(s.grid, w)! }, 0));
  const again = pathOf(s.grid, w);
  if (again) {
    assert.equal(rules.applyAction(s, { type: "trace", cells: again }, 1).ok, false);
    assert.deepEqual(s.misses, [0, 1]);
  }
});

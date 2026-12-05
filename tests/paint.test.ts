import assert from "node:assert/strict";
import { cpuAction } from "../src/games/paint/cpu";
import { applyAction, choices, createInitialState, gainOf, getResult, getTurn, GRIDS, scoresOf, type PaintState } from "../src/games/paint/engine";
import { mixSeed } from "../src/platform/random";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): PaintState {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

test("みんなすみからスタート。スタートの色はみんなちがう", () => {
  for (const size of ["small", "medium", "large"] as const) {
    assert.ok(GRIDS[size].rows > GRIDS[size].cols, "縦長");
    for (let seed = 0; seed < 10; seed++) {
      const s = createInitialState({ size }, seed, 4, []);
      assert.equal(new Set(s.cur).size, 4);
      s.home.forEach((h, p) => assert.equal(s.owner[h], p));
      assert.equal(new Set(s.home).size, 4);
    }
  }
});

test("自分とほかの人の今の色はえらべない。ぬると、となりの同じ色が陣地になる", () => {
  const s = createInitialState({ size: "small" }, 11, 2, []);
  const c = choices(s, 0);
  assert.equal(c.length, 4);
  assert.ok(!c.includes(s.cur[0]) && !c.includes(s.cur[1]));
  assert.equal(applyAction(s, { type: "paint", color: s.cur[1] }, 0).ok, false);
  assert.equal(applyAction(s, { type: "paint", color: c[0] }, 1).ok, false, "番でない");
  const before = scoresOf(s)[0];
  const gain = gainOf(s, 0, c[0]);
  const t = ok(applyAction(s, { type: "paint", color: c[0] }, 0));
  assert.equal(scoresOf(t)[0], before + gain);
  assert.equal(t.cur[0], c[0]);
  t.owner.forEach((o, i) => o === 0 && assert.equal(t.colors[i], c[0]));
  assert.equal(scoresOf(t)[1], scoresOf(s)[1], "ほかの人の陣地はそのまま");
});

test("CPU は広がる色をえらぶ。CPU どうしで最後まで遊べる", () => {
  for (const n of [2, 3, 4]) {
    for (let seed = 0; seed < 5; seed++) {
      let s = createInitialState({ size: "medium" }, seed, n, []);
      let k = 0;
      while (getTurn(s) >= 0) {
        const t = getTurn(s);
        const a = cpuAction(s, t, mixSeed(seed, k));
        assert.ok(choices(s, t).includes(a.color));
        assert.equal(gainOf(s, t, a.color), Math.max(...choices(s, t).map((c) => gainOf(s, t, c))));
        s = ok(applyAction(s, a, t));
        assert.ok(k++ < 1000);
      }
      const r = getResult(s)!;
      assert.ok(r);
      assert.equal(r.details?.length, n);
    }
  }
});

done();

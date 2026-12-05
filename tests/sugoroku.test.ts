import assert from "node:assert/strict";
import { applyAction, cellAt, COURSES, createInitialState, getResult, getTurn, type SugorokuState } from "../src/games/sugoroku/engine";
import { dieRoll } from "../src/platform/random";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): SugorokuState {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}
const roll = { type: "roll" as const };

test("サイコロの目は1〜6で、シードと回数で決まる", () => {
  const seen = new Set<number>();
  for (let i = 0; i < 200; i++) {
    const d = dieRoll(42, i);
    assert.ok(d >= 1 && d <= 6);
    seen.add(d);
    assert.equal(d, dieRoll(42, i));
  }
  assert.equal(seen.size, 6);
});

test("マスはじぐざぐにならび、スタートは左下・どのマスも別の場所", () => {
  for (const g of Object.values(COURSES)) {
    assert.ok(g.rows > g.cols, "縦長");
    assert.deepEqual(cellAt(g, 0), { r: g.rows - 1, c: 0 });
    const keys = new Set(Array.from({ length: g.cols * g.rows }, (_, i) => JSON.stringify(cellAt(g, i))));
    assert.equal(keys.size, g.cols * g.rows);
    // となりのマスは上下左右にとなりあう
    for (let i = 1; i < g.cols * g.rows; i++) {
      const a = cellAt(g, i - 1);
      const b = cellAt(g, i);
      assert.equal(Math.abs(a.r - b.r) + Math.abs(a.c - b.c), 1);
    }
  }
});

test("しかけはスタート・ゴールのそばになく、となりあわない", () => {
  for (let seed = 0; seed < 20; seed++) {
    const s = createInitialState({ course: "long" }, seed, 2, []);
    assert.equal(s.specials[0], null);
    assert.equal(s.specials[1], null);
    assert.equal(s.specials[s.length - 1], null);
    s.specials.forEach((sp, i) => {
      if (sp) assert.ok(!s.specials[i + 1], "となりあわない");
    });
    assert.ok(s.specials.filter(Boolean).length >= 4);
  }
});

test("出た目だけ進む。しかけ：すすむ・もどる・1回休み・もう1回", () => {
  const base = createInitialState({ course: "long" }, 3, 3, []);
  base.specials = base.specials.map(() => null);
  const d = dieRoll(base.seed, 0);
  let s = ok(applyAction(base, roll, 0));
  assert.equal(s.pos[0], d);
  assert.equal(s.turn, 1);
  assert.equal(applyAction(s, roll, 0).ok, false, "番でない");

  const at = (sp: SugorokuState["specials"][number]) => {
    const t = { ...base, specials: base.specials.map((_, i) => (i === d ? sp : null)) };
    return ok(applyAction(t, roll, 0));
  };
  assert.equal(at({ kind: "go", n: 2 }).pos[0], d + 2);
  assert.equal(at({ kind: "back", n: 3 }).pos[0], Math.max(0, d - 3));
  assert.equal(at({ kind: "again" }).turn, 0, "もう1回");
  const r = at({ kind: "rest" });
  assert.equal(r.rest[0], true);
  // 席1・席2がふったあと、席0はとばされて席1へ
  let t = ok(applyAction(r, roll, 1));
  t = { ...t, specials: t.specials.map(() => null) };
  t = ok(applyAction(t, roll, 2));
  assert.equal(t.turn, 1);
  assert.deepEqual(t.last?.skipped, [0]);
  assert.equal(t.rest[0], false);
});

test("ゴールに着いたら勝ち（ぴったりでなくてよい）。最後まで遊べる", () => {
  for (const n of [2, 3, 4]) {
    for (let seed = 0; seed < 10; seed++) {
      let s = createInitialState({ course: "short" }, seed, n, []);
      let k = 0;
      while (getTurn(s) >= 0) {
        s = ok(applyAction(s, roll, getTurn(s)));
        assert.ok(k++ < 500);
      }
      const r = getResult(s)!;
      assert.equal(r.winner, s.winner);
      assert.equal(s.pos[s.winner], s.length - 1);
      assert.equal(r.details?.length, n);
      assert.match(r.details![0], /ゴール$/);
    }
  }
});

done();

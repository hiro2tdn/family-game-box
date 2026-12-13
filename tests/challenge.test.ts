import assert from "node:assert/strict";
import { test } from "vitest";
import { cleanShot, shotOf, SHOT_MAX, type ChallengeState } from "../src/platform/kit/challenge";
import { cleanLive, LIVE_MAX } from "../src/platform/online/sync";
import { rules as stopwatch } from "../src/games/stopwatch/rules";

const start = (): ChallengeState => stopwatch.createInitialState({}, 7, 2, ["", ""]);

test("challenge: a score with a shot stores the shot for that round and seat", () => {
  let s = start();
  const r1 = stopwatch.applyAction(s, { type: "score", value: 3, shot: [[20, 60], [22, 55]] }, 1);
  assert.ok(r1.ok);
  s = r1.state;
  assert.deepEqual(shotOf(s, 0, 1), [[20, 60], [22, 55]]);
  assert.equal(shotOf(s, 0, 0), null);
  const r2 = stopwatch.applyAction(s, { type: "score", value: 5 }, 0);
  assert.ok(r2.ok);
  assert.equal(r2.state.round, 1);
  assert.equal(shotOf(r2.state, 0, 0), null);
  assert.deepEqual(shotOf(r2.state, 0, 1), [[20, 60], [22, 55]]);
});

test("challenge: scores without shots keep the old state shape", () => {
  const r = stopwatch.applyAction(start(), { type: "score", value: 3 }, 0);
  assert.ok(r.ok);
  assert.equal(r.state.shots, undefined);
});

test("challenge: shots that are too big or not JSON are dropped", () => {
  assert.equal(cleanShot("x".repeat(SHOT_MAX + 10)), null);
  assert.equal(cleanShot(undefined), null);
  assert.equal(cleanShot(() => 1), null);
  assert.equal(cleanShot(9.87), 9.87);
  const r = stopwatch.applyAction(start(), { type: "score", value: 3, shot: "x".repeat(SHOT_MAX + 10) }, 0);
  assert.ok(r.ok);
  assert.equal(shotOf(r.state, 0, 0), null);
});

test("live: data must be small JSON", () => {
  assert.deepEqual(cleanLive({ r: 0, d: [1, 2] }), { r: 0, d: [1, 2] });
  assert.equal(cleanLive(undefined), undefined);
  assert.equal(cleanLive("x".repeat(LIVE_MAX + 1)), undefined);
  assert.equal(cleanLive(0), 0);
});

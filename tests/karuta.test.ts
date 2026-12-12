import assert from "node:assert/strict";
import { test } from "vitest";
import { answerOf, countsOf, READS, rules, TIMEOUT_MS, type KarutaState } from "../src/games/karuta/rules";

const start = (players = 3): KarutaState => rules.createInitialState({}, 42, players, []);
function tap(s: KarutaState, player: number, card: number | null, ms: number): KarutaState {
  const r = rules.applyAction(s, { type: "tap", card, ms }, player);
  assert.ok(r.ok, r.ok ? "" : r.reason);
  return r.state;
}
const wrongCard = (s: KarutaState) => s.field.find((c) => c !== answerOf(s))!;

test("karuta: the fastest correct tap wins, whatever order the taps arrive in", () => {
  let s = start();
  const a = answerOf(s)!;
  s = tap(s, 0, a, 1500);
  s = tap(s, 1, a, 900); // later to arrive, but faster on that phone
  assert.equal(s.read, 0);
  s = tap(s, 2, null, 3000);
  assert.equal(s.read, 1);
  assert.equal(s.last?.winner, 1);
  assert.equal(s.last?.ms, 900);
  assert.deepEqual(countsOf(s), [0, 1, 0]);
  assert.equal(s.owner[s.field.indexOf(a)], 1);
});

test("karuta: a wrong tap (otetsuki) cannot win, even if faster", () => {
  let s = start(2);
  const a = answerOf(s)!;
  s = tap(s, 0, wrongCard(s), 200);
  s = tap(s, 1, a, 2000);
  assert.equal(s.last?.winner, 1);
  assert.deepEqual(s.last?.wrong, [0]);
});

test("karuta: if nobody takes it the card leaves the field", () => {
  let s = start(2);
  const a = answerOf(s)!;
  s = tap(s, 0, null, TIMEOUT_MS);
  s = tap(s, 1, wrongCard(s), 500);
  assert.equal(s.last?.winner, null);
  assert.equal(s.owner[s.field.indexOf(a)], -1);
  // a taken / gone card cannot be tapped again
  const r = rules.applyAction(s, { type: "tap", card: a, ms: 100 }, 0);
  assert.equal(r.ok, false);
});

test("karuta: one tap per read and the game ends after all reads", () => {
  let s = start(2);
  s = tap(s, 0, answerOf(s), 700);
  assert.equal(rules.applyAction(s, { type: "tap", card: null, ms: 1 }, 0).ok, false);
  s = tap(s, 1, null, TIMEOUT_MS);
  while (s.read < READS) {
    s = tap(s, 0, answerOf(s), 800);
    s = tap(s, 1, answerOf(s), 600);
  }
  const res = rules.getResult(s);
  assert.ok(res);
  assert.equal(res.winner, 1);
});

test("karuta: same time is broken the same way on every screen", () => {
  const run = () => {
    let s = start(2);
    s = tap(s, 0, answerOf(s), 1000);
    return tap(s, 1, answerOf(s), 1000).last?.winner;
  };
  assert.equal(run(), run());
});

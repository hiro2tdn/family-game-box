import assert from "node:assert/strict";
import { cpuAction } from "../src/games/cards/cpu";
import { applyAction, canPlay, createInitialState, DECK, getResult, getTurn, HAND, topCard, type CardsState } from "../src/games/cards/engine";
import { mixSeed } from "../src/platform/random";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): CardsState {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}
const all = (s: CardsState) => [...s.deck, ...s.pile, ...s.hands.flat()].sort((a, b) => a - b);

test("配る：みんな同じ枚数。最初のカードはどれでもカードでない。カードは全部そろっている", () => {
  for (const n of [2, 3, 4]) {
    const s = createInitialState(9, n, []);
    s.hands.forEach((h) => assert.equal(h.length, HAND));
    assert.ok(DECK[topCard(s)].suit >= 0);
    assert.deepEqual(all(s), DECK.map((_, i) => i));
  }
});

test("色か数が同じなら出せる。どれでもカードは色をえらぶ", () => {
  const s = createInitialState(2, 2, []);
  const top = DECK[topCard(s)];
  const sameSuit = DECK.findIndex((c) => c.suit === top.suit && c.num !== top.num);
  const sameNum = DECK.findIndex((c) => c.suit !== top.suit && c.suit >= 0 && c.num === top.num);
  const neither = DECK.findIndex((c) => c.suit >= 0 && c.suit !== top.suit && c.num !== top.num);
  const wild = DECK.findIndex((c) => c.suit < 0);
  assert.ok(canPlay(s, sameSuit) && canPlay(s, sameNum) && canPlay(s, wild));
  assert.ok(!canPlay(s, neither));
  s.hands[0] = [neither, wild];
  assert.equal(applyAction(s, { type: "play", card: neither }, 0).ok, false);
  assert.equal(applyAction(s, { type: "play", card: wild }, 0).ok, false, "色をえらんでいない");
  assert.equal(applyAction(s, { type: "play", card: sameSuit }, 0).ok, false, "持っていない");
  const t = ok(applyAction(s, { type: "play", card: wild, suit: 2 }, 0));
  assert.equal(t.suit, 2);
  assert.equal(t.turn, 1);
  assert.deepEqual(t.hands[0], [neither]);
});

test("引くと1枚ふえて次の人。山札がなくなったら出したカードをまぜなおす", () => {
  const s = createInitialState(4, 2, []);
  const t = ok(applyAction(s, { type: "draw" }, 0));
  assert.equal(t.hands[0].length, HAND + 1);
  assert.equal(t.turn, 1);
  const u: CardsState = { ...s, deck: [], pile: [...s.deck, ...s.pile] };
  const v = ok(applyAction(u, { type: "draw" }, 0));
  assert.equal(v.pile.length, 1);
  assert.equal(v.reshuffles, 1);
  assert.deepEqual(all(v), DECK.map((_, i) => i));
});

test("手札がなくなったら勝ち。CPU どうしで最後まで遊べる", () => {
  for (const n of [2, 3, 4]) {
    for (let seed = 0; seed < 8; seed++) {
      let s = createInitialState(seed, n, []);
      let k = 0;
      while (getTurn(s) >= 0) {
        const t = getTurn(s);
        s = ok(applyAction(s, cpuAction(s, t, mixSeed(seed, k)), t));
        assert.ok(k++ < 3000);
      }
      const r = getResult(s)!;
      if (s.winner >= 0) {
        assert.equal(r.winner, s.winner);
        assert.equal(s.hands[s.winner].length, 0);
      }
      assert.equal(r.details?.length, n);
      assert.deepEqual(all(s), DECK.map((_, i) => i));
    }
  }
});

done();

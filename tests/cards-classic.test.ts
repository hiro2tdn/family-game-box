/**
 * ハーツ（tricks）・スコパ（sumcapture）・セブンブリッジ（rummy）の決まり
 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { rules as hearts, FIRST, QUEEN, playable, passShift, type TricksState } from "../src/games/tricks/rules";
import { rules as scopa, captures, dealPoints, primiera, SETTEBELLO, type SumState } from "../src/games/sumcapture/rules";
import { rules as bridge, canLayoff, isMeld, type RummyState } from "../src/games/rummy/rules";

const ok = <S, A>(r: { applyAction: (s: S, a: A, p: number) => { ok: true; state: S } | { ok: false; reason: string } }, s: S, p: number, a: A): S => {
  const x = r.applyAction(s, a, p);
  assert.ok(x.ok, x.ok ? "" : x.reason);
  return x.state;
};

// ---- ハーツ：カード番号 = マーク × 13 + (数 - 1)。✿（マーク2）がハート
const h = (suit: number, rank: number) => suit * 13 + rank - 1;

test("ハーツ：みんなが3枚選んだら、いっせいに渡す（1回目は左）", () => {
  let s = hearts.createInitialState({}, 3, 4, []);
  assert.ok(s.passing);
  assert.equal(passShift(4, 0), 1);
  const picks = s.hands.map((hd) => hd.slice(0, 3));
  for (let p = 0; p < 4; p++) s = ok(hearts, s, p, { type: "pass", ids: picks[p] });
  assert.ok(!s.passing);
  for (let p = 0; p < 4; p++) assert.ok(picks[(p + 3) % 4].every((id) => s.hands[p].includes(id)), "右どなりから3枚もらう");
  assert.ok(s.hands[s.turn].includes(FIRST));
});

test("ハーツ：最初は★の2から。ハートが出るまでハートから始められない", () => {
  const base: TricksState = { ...hearts.createInitialState({}, 1, 3, []), passing: false };
  const s: TricksState = { ...base, hands: [[FIRST, h(2, 5)], [h(0, 9), h(2, 3)], [h(1, 4), h(3, 5)]], turn: 0 };
  assert.deepEqual(playable(s, 0), [FIRST]);
  const t: TricksState = { ...s, first: false, hands: [[h(2, 5), h(1, 3)], s.hands[1], s.hands[2]] };
  assert.deepEqual(playable(t, 0), [h(1, 3)]);
  assert.deepEqual(playable({ ...t, hearts: true }, 0), [h(2, 5), h(1, 3)]);
});

test("ハーツ：点はハート1点・♣の12が13点。1人で全部取るとムーン", () => {
  // 最後の1回だけ残した状態で、0 がハート12枚と♣の12（25点）を取っている。最後の回でハートを取ると26点で、ムーン。
  // ほかの人が100点をこえるので、そこで終わり
  const base: TricksState = { ...hearts.createInitialState({}, 1, 3, []), passing: false, first: false, hearts: true };
  let s: TricksState = { ...base, hands: [[h(0, 1)], [h(2, 5)], [h(0, 6)]], turn: 0, taken: [25, 0, 0], hand: 5, score: [3, 74, 80] };
  s = ok(hearts, s, 0, { type: "play", id: h(0, 1) });
  s = ok(hearts, s, 1, { type: "play", id: h(2, 5) });
  s = ok(hearts, s, 2, { type: "play", id: h(0, 6) });
  assert.ok(s.over);
  assert.deepEqual(s.lastHand, { points: [0, 26, 26], moon: 0 });
  assert.deepEqual(s.score, [3, 100, 106]);
  assert.equal(hearts.getResult(s)?.winner, 0);
  assert.equal(QUEEN % 13, 11);
});

test("ハーツ：だれも100点にならなければ次の配りへ。渡す相手は 左・右・向かい・なし", () => {
  const base: TricksState = { ...hearts.createInitialState({}, 1, 4, []), passing: false, first: false, hearts: true };
  let s: TricksState = { ...base, hands: [[h(0, 1)], [h(2, 5)], [h(0, 6)], [h(0, 7)]], turn: 0, taken: [0, 0, 0, 0], hand: 0, score: [3, 4, 5, 6] };
  for (const p of [0, 1, 2, 3]) s = ok(hearts, s, p, { type: "play", id: s.hands[p][0] });
  assert.ok(!s.over);
  assert.equal(s.hand, 1);
  assert.deepEqual([0, 1, 2, 3, 4].map((k) => passShift(4, k)), [1, 3, 2, 0, 1]);
  assert.deepEqual([0, 1, 2, 3].map((k) => passShift(3, k)), [1, 2, 0, 1]);
});

// ---- スコパ：カード番号 = マーク × 10 + (数 - 1)
const c = (suit: number, rank: number) => suit * 10 + rank - 1;

test("スコパ：同じ数があれば、その1枚しか取れない。取れるときは置けない", () => {
  assert.deepEqual(captures([c(1, 7), c(1, 3), c(2, 4)], 7), [[c(1, 7)]]);
  assert.deepEqual(captures([c(1, 3), c(2, 4)], 7), [[c(1, 3), c(2, 4)]]);
  const s: SumState = { ...scopa.createInitialState({}, 1, 2, []), table: [c(1, 7), c(1, 3), c(2, 4)], hands: [[c(0, 7), c(0, 1), c(0, 2)], [c(3, 1), c(3, 2), c(3, 3)]], turn: 0 };
  assert.equal(scopa.applyAction(s, { type: "play", id: c(0, 7), take: [c(1, 3), c(2, 4)] }, 0).ok, false);
  assert.equal(scopa.applyAction(s, { type: "play", id: c(0, 7), take: [] }, 0).ok, false);
  const t = ok(scopa, s, 0, { type: "play", id: c(0, 7), take: [c(1, 7)] });
  assert.deepEqual(t.piles[0].sort(), [c(0, 7), c(1, 7)].sort());
});

test("スコパ：場を空にするとスコパ", () => {
  const s: SumState = { ...scopa.createInitialState({}, 1, 2, []), table: [c(1, 3), c(2, 4)], hands: [[c(0, 7), c(0, 1)], [c(3, 1), c(3, 2)]], turn: 0 };
  const t = ok(scopa, s, 0, { type: "play", id: c(0, 7), take: [c(1, 3), c(2, 4)] });
  assert.equal(t.scopas[0], 1);
});

test("スコパ：配り終わりの点（枚数・★の枚数・★の7・プリミエラ、同じなら点なし）", () => {
  const all = [0, 1, 2, 3].map((suit) => c(suit, 7));
  assert.equal(primiera(all), 84);
  assert.equal(primiera([c(0, 7)]), 0, "取っていないマークがあれば 0");
  const { points } = dealPoints({ piles: [[...all, c(0, 1)], [c(1, 1), c(2, 2)]], scopas: [0, 2] });
  assert.ok([...all].includes(SETTEBELLO));
  assert.deepEqual(points, [4, 2]);
});

// ---- セブンブリッジ：カード番号 = マーク × 13 + (数 - 1)
test("セブンブリッジ：7は1枚でも出せる。12・13・1 もつながる", () => {
  assert.ok(isMeld([h(0, 7)]));
  assert.ok(isMeld([h(1, 12), h(1, 13), h(1, 1)]));
  assert.ok(!isMeld([h(1, 13), h(1, 1), h(1, 2)]));
  assert.ok(!isMeld([h(1, 5), h(2, 5)]));
  assert.ok(canLayoff([h(0, 7)], h(0, 8)), "7の組に同じマークの8");
  assert.ok(!canLayoff([h(0, 7)], h(1, 8)));
});

test("セブンブリッジ：組を出してからでないと付けられない", () => {
  const base = bridge.createInitialState({}, 1, 2, []);
  const s: RummyState = { ...base, hands: [[h(0, 8), h(0, 2), h(1, 7)], [h(3, 3)]], melds: [[], [[h(0, 7)]]], phase: "play", turn: 0 };
  assert.equal(bridge.applyAction(s, { type: "layoff", id: h(0, 8), seat: 1, meld: 0 }, 0).ok, false);
  const t = ok(bridge, s, 0, { type: "meld", ids: [h(1, 7)] });
  const u = ok(bridge, t, 0, { type: "layoff", id: h(0, 8), seat: 1, meld: 0 });
  assert.deepEqual(u.melds[1][0], [h(0, 7), h(0, 8)]);
});

test("セブンブリッジ：捨てたカードと同じ数を2枚持つ人はポンできる", () => {
  const base = bridge.createInitialState({}, 1, 3, []);
  let s: RummyState = { ...base, hands: [[h(0, 5), h(0, 9)], [h(1, 5), h(2, 5), h(3, 9)], [h(3, 1)]], phase: "play", turn: 0 };
  s = ok(bridge, s, 0, { type: "discard", id: h(0, 5) });
  assert.equal(s.phase, "pon");
  s = ok(bridge, s, 1, { type: "pon" });
  assert.equal(s.turn, 1);
  assert.equal(s.phase, "play");
  assert.equal(s.melds[1][0].length, 3);
  assert.deepEqual(s.hands[1], [h(3, 9)]);
});

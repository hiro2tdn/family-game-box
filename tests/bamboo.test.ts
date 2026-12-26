import { assert, test } from "vitest";
import { scoreOf, waitsOf, type WinContext } from "../src/games/bamboo/hand";
import { rules, START, type BambooAction, type BambooState } from "../src/games/bamboo/rules";
import { HIDDEN } from "../src/platform/kit/hide";

const plain: WinContext = { tsumo: false, riichi: false, doubleRiichi: false, ippatsu: false, last: false, first: null };
const T = (x: string) => [...x].map(Number);
const names = (hand: string, win: number, ctx: Partial<WinContext> = {}) => scoreOf(T(hand), win, { ...plain, ...ctx }, false)!.yaku.map((y) => y.name);

const start = () => rules.createInitialState({ hints: true }, 3, 2, ["あ", "い"]);
const act = (s: BambooState, a: BambooAction, p: number) => {
  const r = rules.applyAction(s, a, p);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};
/** 席0の番。席0は 1 を引いて持ち、席1は hand で待っている */
const table = (hand: string, extra: Partial<BambooState> = {}): BambooState => ({
  ...start(), hands: [T("1122334456799"), T(hand)], drawn: 1, wall: [5, 6, 7, 8], discards: [[{ tile: 9, riichi: false }], [{ tile: 2, riichi: false }]], turn: 0, phase: "discard", ...extra,
});

test("バンブー麻雀：待ち", () => {
  assert.deepEqual(waitsOf(T("1112345678999")), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(waitsOf(T("1133557799224")), [4]); // 七対子
  assert.deepEqual(waitsOf(T("2345678")), []); // 13枚でない
  // 4枚とも持っている牌は待ちに入らない
  assert.notInclude(waitsOf(T("1111234567899")), 1);
});

test("バンブー麻雀：役と点", () => {
  assert.deepEqual(names("1112345678999", 5), ["九蓮宝燈"]);
  assert.deepEqual(names("2223334446668", 8), ["緑一色", "四暗刻"]);
  // シャンポン待ちのロンは三暗刻と対々和、ツモなら四暗刻
  assert.deepEqual(names("1113335557799", 9), ["対々和", "三暗刻", "清一色"]);
  assert.deepEqual(names("1113335557799", 9, { tsumo: true }), ["四暗刻"]);
  assert.deepEqual(names("1133557799224", 4), ["七対子", "清一色"]);
  assert.deepEqual(names("1234567892355", 4), ["平和", "一気通貫", "清一色"]);
  assert.deepEqual(names("2233445566778", 8), ["タンヤオ", "平和", "二盃口", "清一色"]);
  // 真ん中の待ち（カンチャン）に平和は付かない
  assert.notInclude(names("1234567892455", 3), "平和");
  const s = scoreOf(T("1234567892355"), 4, { ...plain, riichi: true, ippatsu: true }, true)!;
  assert.deepEqual([s.han, s.rank, s.points], [11, "三倍満", 36000]);
  assert.equal(scoreOf(T("1133557799224"), 5, plain, false), null);
});

test("バンブー麻雀：ロンの点の動きと、次の局で親が代わること", () => {
  let s = act(table("2345678992355"), { type: "discard", tile: 1, riichi: false }, 0);
  assert.equal(s.phase, "ron");
  // 捨てた人には、相手が1枚引いたようにしか見えない
  const v = rules.view!(s, 0);
  assert.deepEqual([v.phase, v.drawn, v.wall.length], ["discard", HIDDEN, 3]);
  assert.isTrue(v.hands[1].every((t) => t === HIDDEN));
  s = act(s, { type: "ron" }, 1);
  const pts = s.end!.score!.points;
  assert.deepEqual(s.points, [START - pts, START + pts]);
  s = act(act(s, { type: "next" }, 0), { type: "next" }, 1);
  assert.deepEqual([s.round, s.dealer, s.turn, s.wall.length], [1, 1, 1, 9]);
});

test("バンブー麻雀：フリテンと見送り", () => {
  // 自分の捨て牌に待ちがあると、ロンできずに引く
  const furiten = act(table("2345678992355", { discards: [[], [{ tile: 4, riichi: false }]] }), { type: "discard", tile: 1, riichi: false }, 0);
  assert.deepEqual([furiten.phase, furiten.turn], ["discard", 1]);
  // 見送ったら、次に捨てるまでロンできない。リーチ中は、その局の終わりまで
  for (const riichi of [false, true]) {
    let s = act(act(table("2345678992355", { riichi: [false, riichi] }), { type: "discard", tile: 1, riichi: false }, 0), { type: "pass" }, 1);
    assert.deepEqual([s.phase, s.missed[1]], ["discard", true]);
    assert.isFalse(rules.view!(s, 0).missed[1]);
    s = act(s, { type: "discard", tile: s.drawn!, riichi: false }, 1);
    assert.equal(s.missed[1], riichi);
  }
});

test("バンブー麻雀：リーチのあとは引いた牌しか捨てられない。最後の牌のあとは流局で点は動かない", () => {
  const s = table("2345678992355", { turn: 1, drawn: 6, riichi: [false, true], wall: [] });
  assert.isFalse(rules.applyAction(s, { type: "discard", tile: 2, riichi: false }, 1).ok);
  assert.isFalse(rules.applyAction(s, { type: "discard", tile: 6, riichi: true }, 1).ok);
  const e = act({ ...s, hands: [T("1133557799228"), s.hands[1]] }, { type: "discard", tile: 6, riichi: false }, 1);
  assert.deepEqual([e.phase, e.end!.winner, ...e.points], ["end", null, START, START]);
});

/**
 * ゲームの共通の道具（src/platform/kit・ranking・random）を直接確かめる。
 * どれも多くのゲームが使うので、ここが壊れると何本ものゲームがいっしょにおかしくなる
 */
import assert from "node:assert/strict";
import { test } from "vitest";
import { cardOf, deal, makeDeck, shuffledIds, sortHand } from "../src/platform/kit/cards";
import { pick, pickBest, randInt } from "../src/platform/kit/cpu";
import { duoBase, duoRules, levelSearch, other, searchBest, slips } from "../src/platform/kit/duo";
import { cornerOf, DIRS8, facingMe, floodFrom, gridOf, idxOf, inGrid, neighborsOf, rcOf } from "../src/platform/kit/grid";
import { clampSeats, labelOf, mostVoted, nextSeat, othersOf, partyBase, partyRules, SEAT_NAMES } from "../src/platform/kit/party";
import { roundsRules, type RoundsState } from "../src/platform/kit/rounds";
import { turnRules } from "../src/platform/kit/turns";
import { diceRoll, dieRoll, mixSeed, seededRandom, shuffled } from "../src/platform/random";
import { rankResult } from "../src/platform/ranking";

const label = (i: number) => `席${i}`;

// ---- ranking ----

test("rankResult：1位が1人ならその人の勝ち。順位は点の多い順", () => {
  const r = rankResult([3, 7, 5], label, "点", "合計");
  assert.equal(r.winner, 1);
  assert.equal(r.winners, undefined);
  assert.equal(r.reason, "合計");
  assert.deepEqual(r.details, ["1位　席1　7点", "2位　席2　5点", "3位　席0　3点"]);
});

test("rankResult：1位が何人かいればその人たちみんなの勝ち。同じ点は同じ順位", () => {
  const r = rankResult([5, 2, 5, 1], label, "点", "合計");
  assert.equal(r.winner, null);
  assert.deepEqual(r.winners, [0, 2]);
  assert.deepEqual(r.details, ["1位　席0　5点", "1位　席2　5点", "3位　席1　2点", "4位　席3　1点"]);
});

test("rankResult：全員同じ点なら引き分け", () => {
  const r = rankResult([4, 4, 4], label, "点", "合計");
  assert.equal(r.winner, null);
  assert.equal(r.winners, undefined);
});

test("rankResult：lowerWins なら点の少ない人が上。format で見せ方を変えられる", () => {
  const r = rankResult([3, 1, 2], label, "秒", "時間", true, (s) => s.toFixed(1));
  assert.equal(r.winner, 1);
  assert.deepEqual(r.details, ["1位　席1　1.0秒", "2位　席2　2.0秒", "3位　席0　3.0秒"]);
});

// ---- random ----

test("seededRandom：同じシードなら同じ並び。0以上1未満", () => {
  const a = seededRandom(123);
  const b = seededRandom(123);
  for (let i = 0; i < 200; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
  assert.notEqual(seededRandom(1)(), seededRandom(2)());
});

test("mixSeed：決定的で、順番や数が違えば別のシード", () => {
  assert.equal(mixSeed(5, 9), mixSeed(5, 9));
  assert.notEqual(mixSeed(5, 9), mixSeed(9, 5));
  assert.notEqual(mixSeed(5, 9), mixSeed(5, 10));
  assert.ok(Number.isInteger(mixSeed(5, 9)));
});

test("shuffled：元の配列は変えず、中身は同じ", () => {
  const list = [1, 2, 3, 4, 5, 6, 7, 8];
  const s = shuffled(list, seededRandom(4));
  assert.deepEqual(list, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...s].sort((x, y) => x - y), list);
  assert.deepEqual(s, shuffled(list, seededRandom(4)));
});

test("dieRoll・diceRoll：1〜6の目がどれも出て、決定的", () => {
  const seen = new Set<number>();
  for (let i = 0; i < 300; i++) {
    const d = dieRoll(77, i);
    assert.ok(Number.isInteger(d) && d >= 1 && d <= 6);
    assert.equal(d, dieRoll(77, i));
    seen.add(d);
  }
  assert.equal(seen.size, 6);
  assert.deepEqual(diceRoll(8, 5), [0, 1, 2, 3, 4].map((i) => dieRoll(8, i)));
});

// ---- cpu ----

test("pick・pickBest・randInt", () => {
  const rand = seededRandom(1);
  for (let i = 0; i < 50; i++) assert.ok([1, 2, 3].includes(pick([1, 2, 3], rand)));
  assert.equal(pick([], rand), undefined);
  assert.equal(pickBest([1, 5, 3], (x) => x, rand), 5);
  // 同じ点ならその中からランダム（どれも選ばれうる）
  const seen = new Set<number>();
  for (let i = 0; i < 100; i++) seen.add(pickBest([4, 2, 4, 6, 6], (x) => (x >= 4 ? 1 : 0), rand));
  assert.deepEqual([...seen].sort(), [4, 6]);
  for (let i = 0; i < 100; i++) {
    const v = randInt(rand, 3, 5);
    assert.ok(Number.isInteger(v) && v >= 3 && v <= 5);
  }
});

// ---- grid ----

test("grid：番号と行・列の行き来、盤の中か", () => {
  const g = { cols: 5, rows: 3 };
  assert.deepEqual(rcOf(g, 7), { r: 1, c: 2 });
  assert.equal(idxOf(g, 1, 2), 7);
  for (let i = 0; i < 15; i++) {
    const { r, c } = rcOf(g, i);
    assert.equal(idxOf(g, r, c), i);
    assert.ok(inGrid(g, r, c));
  }
  assert.ok(!inGrid(g, -1, 0) && !inGrid(g, 3, 0) && !inGrid(g, 0, 5) && !inGrid(g, 0, -1));
});

test("gridOf：大きさを決めた盤の rc・at・inside", () => {
  const { rc, at, inside } = gridOf(7, 9);
  assert.deepEqual(rc(10), [1, 3]);
  assert.equal(at(1, 3), 10);
  assert.ok(inside(8, 6) && !inside(9, 0) && !inside(0, 7));
  assert.ok(gridOf(4).inside(3, 3) && !gridOf(4).inside(4, 0));
});

test("facingMe：席1だけ盤を180度回す", () => {
  assert.equal(facingMe(0, 64)(0), 0);
  assert.equal(facingMe(null, 64)(5), 5);
  assert.equal(facingMe(1, 64)(0), 63);
  assert.equal(facingMe(1, 63)(62), 0);
});

test("grid：隣のマスは盤の外を含まない", () => {
  const g = { cols: 3, rows: 3 };
  assert.deepEqual(neighborsOf(g, 0).sort(), [1, 3]);
  assert.deepEqual(neighborsOf(g, 4).sort(), [1, 3, 5, 7]);
  assert.deepEqual(neighborsOf(g, 0, DIRS8).sort(), [1, 3, 4]);
  assert.equal(neighborsOf(g, 4, DIRS8).length, 8);
});

test("grid：floodFrom はつながっているマスだけ", () => {
  // 0 1 1
  // 1 0 1
  // 1 1 0   （1 の上をたどる）
  const g = { cols: 3, rows: 3 };
  const cells = [0, 1, 1, 1, 0, 1, 1, 1, 0];
  assert.deepEqual(floodFrom(g, 1, (i) => cells[i] === 1).sort(), [1, 2, 5]);
  assert.deepEqual(floodFrom(g, 1, (i) => cells[i] === 1, DIRS8).sort(), [1, 2, 3, 5, 6, 7]);
});

test("grid：席ごとのすみは4つとも違う", () => {
  const g = { cols: 6, rows: 4 };
  const corners = [0, 1, 2, 3].map((s) => cornerOf(g, s));
  assert.equal(new Set(corners).size, 4);
  assert.deepEqual(corners.sort((a, b) => a - b), [0, 5, 18, 23]);
});

// ---- cards ----

test("cards：山は全部ちがうカード。番号とマーク・数が対応する", () => {
  const deck = makeDeck();
  assert.equal(deck.length, 52);
  deck.forEach((c, id) => assert.deepEqual(cardOf(id), c));
  assert.deepEqual(cardOf(13), { suit: 1, rank: 1 });
  assert.deepEqual(makeDeck(5, 3).length, 15);
});

test("cards：sortHand はマーク・数の順。元の手札は変えない", () => {
  const deck = makeDeck();
  const hand = [27, 3, 14, 0];
  assert.deepEqual(sortHand(hand, deck), [0, 3, 14, 27]);
  assert.deepEqual(hand, [27, 3, 14, 0]);
  // カードを引く関数でもよい。"rank" なら数・マークの順
  assert.deepEqual(sortHand(hand, (id) => cardOf(id)), [0, 3, 14, 27]);
  assert.deepEqual(sortHand(hand, (id) => cardOf(id), "rank"), [0, 14, 27, 3]);
});

test("cards：deal は山の後ろから配り、山を減らす。足りなければある分だけ", () => {
  const deck = [0, 1, 2, 3, 4, 5, 6];
  assert.deepEqual(deal(deck, 2, 3), [
    [4, 5, 6],
    [1, 2, 3],
  ]);
  assert.deepEqual(deck, [0]);
  assert.deepEqual(deal(deck, 2, 3), [[0], []]);
});

test("cards：shuffledIds は 0〜n-1 を1枚ずつ", () => {
  const ids = shuffledIds(20, seededRandom(3));
  assert.deepEqual([...ids].sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i));
});

// ---- party ----

test("party：席の数は2〜4に収め、名前のない席は空にする", () => {
  assert.equal(clampSeats(1), 2);
  assert.equal(clampSeats(6), 4);
  assert.equal(clampSeats(3, 3, 4), 3);
  assert.deepEqual(partyBase(3, ["あ"]), { players: 3, names: ["あ", "", ""] });
  assert.deepEqual(partyBase(9, ["a", "b", "c", "d", "e"]), { players: 4, names: ["a", "b", "c", "d"] });
});

test("party：呼び名は入力した名前、なければ席の色の名前", () => {
  assert.equal(labelOf(["はな", ""], 0), "はな");
  assert.equal(labelOf(["はな", ""], 1), SEAT_NAMES[1]);
  assert.equal(labelOf([], 9), "10番");
  assert.deepEqual(partyRules(3).playerNames, SEAT_NAMES.slice(0, 4));
  assert.equal(partyRules(3).minPlayers, 3);
});

test("party：番の回し方とほかの席", () => {
  assert.equal(nextSeat({ players: 3 }, 2), 0);
  assert.equal(nextSeat({ players: 3 }, 0), 1);
  assert.deepEqual(othersOf(4, 1), [2, 3, 0]);
  assert.deepEqual(othersOf(2, 1), [0]);
});

// ---- turns ----

test("turnRules：終わったゲームと番でない人の操作は、play を呼ぶ前に弾く", () => {
  type S = { turn: number; n: number };
  let called = 0;
  const t = turnRules<S, number>(
    (s) => s.n >= 3,
    (s, a) => {
      called++;
      return { ok: true, state: { turn: 1 - s.turn, n: s.n + a } };
    },
  );
  assert.equal(t.applyAction({ turn: 0, n: 0 }, 1, 1).ok, false);
  assert.equal(t.applyAction({ turn: 0, n: 3 }, 1, 0).ok, false);
  assert.equal(called, 0);
  const r = t.applyAction({ turn: 0, n: 0 }, 1, 0);
  assert.deepEqual(r, { ok: true, state: { turn: 1, n: 1 } });
  assert.equal(t.getTurn({ turn: 1, n: 1 }), 1);
  assert.equal(t.getTurn({ turn: 1, n: 3 }), -1);
});

// ---- duo ----

test("duo：設定と相手の席", () => {
  assert.deepEqual(duoBase(["a"]), { players: 2, names: ["a", ""] });
  const d = duoRules();
  assert.equal(d.seats, 2);
  assert.equal("category" in d, false);
  assert.equal(other(0), 1);
  assert.equal(other(1), 0);
});

/**
 * 小さな山取り（1〜2個取る。最後の1個を取ると勝ち）。
 * 残りが3の倍数の番の人は負けなので、正しく読めば「相手に3の倍数を残す」手を選ぶ
 */
type Nim = { left: number; turn: number };
const nimSearch = {
  moves: (s: Nim) => [1, 2].filter((k) => k <= s.left),
  play: (s: Nim, k: number): Nim => ({ left: s.left - k, turn: 1 - s.turn }),
  turn: (s: Nim) => (s.left === 0 ? -1 : s.turn),
  // 終わったら、最後に取った人（番でない方）の勝ち
  evaluate: (s: Nim, me: number) => (s.left === 0 ? (s.turn === me ? -100 : 100) : 0),
};

test("searchBest：最後まで読めば勝てる手を選ぶ", () => {
  for (const left of [4, 5, 7, 8, 10]) {
    const k = searchBest({ left, turn: 0 }, 0, { ...nimSearch, depth: 12, rand: seededRandom(left) });
    assert.equal((left - k) % 3, 0, `残り${left}から${k}個取った`);
  }
  // 席1の番でも同じ（me から見た点で選ぶ）
  assert.equal(searchBest({ left: 5, turn: 1 }, 1, { ...nimSearch, depth: 12, rand: seededRandom(1) }), 2);
});

test("levelSearch：普通・強いはよく読み、弱いはときどき適当な手。どれも決定的", () => {
  for (const level of [1, 2] as const) {
    for (let seed = 0; seed < 20; seed++) assert.equal(levelSearch({ left: 7, turn: 0 }, 0, level, seed, { ...nimSearch, depth: [1, 8, 12] }), 1);
  }
  const weak = Array.from({ length: 200 }, (_, seed) => levelSearch({ left: 7, turn: 0 }, 0, 0, seed, { ...nimSearch, depth: [8, 8, 8] }));
  assert.ok(weak.includes(2), "弱い CPU は、ときどき読まずに手を選ぶ");
  assert.ok(weak.filter((k) => k === 1).length > weak.length / 2, "弱い CPU も、たいていは読んだ手");
  assert.equal(levelSearch({ left: 7, turn: 0 }, 0, 0, 3, { ...nimSearch, depth: [8, 8, 8] }), weak[3]);
  assert.equal(slips(1, () => 0), false);
  assert.equal(slips(0, () => 0), true);
});

// ---- rounds ----

/** みんなで1〜3を選び、一番大きい数を選んだ人（1人だけのとき）に1点 */
const highest = roundsRules<null>({
  id: "test-rounds",
  name: "テスト",
  description: "テスト",
  category: "mind",
  howToPlay: [],
  rounds: (players) => players + 1,
  unit: "点",
  choices: () => [1, 2, 3],
  resolve: (_s, picks) => {
    const top = Math.max(...(picks as number[]));
    const who = picks.filter((p) => p === top).length === 1 ? picks.indexOf(top) : -1;
    return { points: picks.map((_, i) => (i === who ? 1 : 0)), note: who >= 0 ? "勝ち" : "なし" };
  },
  cpuPick: (_s, _seat, rand) => 1 + Math.floor(rand() * 3),
});

test("roundsRules：みんなが選ぶまで点は決まらず、選んだ人はもう選べない", () => {
  const s0 = highest.createInitialState({}, 1, 3, []);
  assert.equal(s0.rounds, 4);
  assert.deepEqual(highest.getActors!(s0), [0, 1, 2]);
  const r1 = highest.applyAction(s0, { type: "pick", value: 3 }, 1);
  assert.ok(r1.ok);
  const s1 = r1.state as RoundsState<null>;
  assert.deepEqual(highest.getActors!(s1), [0, 2]);
  assert.equal(highest.applyAction(s1, { type: "pick", value: 2 }, 1).ok, false, "2回は選べない");
  assert.equal(highest.applyAction(s1, { type: "pick", value: 9 }, 0).ok, false, "選べないもの");
  assert.deepEqual(s1.scores, [0, 0, 0]);
  const s2 = (highest.applyAction(s1, { type: "pick", value: 1 }, 0) as { state: RoundsState<null> }).state;
  const s3 = (highest.applyAction(s2, { type: "pick", value: 2 }, 2) as { state: RoundsState<null> }).state;
  assert.equal(s3.round, 1);
  assert.deepEqual(s3.scores, [0, 1, 0]);
  assert.deepEqual(s3.picks, [null, null, null]);
  assert.deepEqual(s3.history, [{ picks: [1, 3, 2], points: [0, 1, 0], note: "勝ち" }]);
});

test("roundsRules：決まった回数で終わり、合計点で順位", () => {
  let s = highest.createInitialState({}, 1, 2, []);
  const picks = [
    [3, 1],
    [3, 1],
    [2, 2],
  ];
  for (const round of picks) round.forEach((v, p) => (s = (highest.applyAction(s, { type: "pick", value: v }, p) as { state: RoundsState<null> }).state));
  assert.equal(highest.getResult(s)?.winner, 0);
  assert.deepEqual(highest.getActors!(s), []);
  assert.equal(highest.applyAction(s, { type: "pick", value: 1 }, 0).ok, false);
});

test("mostVoted：一番票を集めた席。同じ票数なら -1", () => {
  assert.equal(mostVoted([1, 2, 1]), 1);
  assert.equal(mostVoted([1, 0, 3, 2]), -1);
  assert.equal(mostVoted([2, 2, 1, -1]), 2, "まだ選んでいない席は数えない");
  assert.equal(mostVoted([-1, -1, -1]), -1);
});

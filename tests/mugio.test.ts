import assert from "node:assert/strict";
import {
  applyAction,
  BAG,
  bagLeft,
  canStop,
  clampCpus,
  clampRounds,
  cpuRange,
  cpuWantsDraw,
  createInitialState,
  getTurn,
  KINDS,
  MUGIO_BONUS,
  posOfSeat,
  roundOrder,
  stake,
  tableAt,
  winnerSeats,
} from "../src/games/mugio/engine";
import type { CardKind, MugioAction, MugioState } from "../src/games/mugio/types";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): MugioState {
  if (!r.ok) throw new Error(`操作が拒否されました: ${r.reason}`);
  return r.state;
}

/** 人1人と CPU で、人の番の頭から始まる状態を作る。bag は次にめくる順（先頭から） */
function make(bag: CardKind[], opts: { cpus?: number; rounds?: number } = {}): MugioState {
  for (let seed = 1; ; seed++) {
    const s = createInitialState({ cpus: opts.cpus ?? 1, rounds: opts.rounds ?? 4 }, seed, 1, ["わたし"]);
    // 人が最初の番になる並びを探す（CPU の番が先に進んでいないもの）
    if (posOfSeat(s, 0) !== 0) continue;
    const rest = s.bag.slice(0, s.bag.length - bag.length);
    return { ...s, bag: [...rest, ...[...bag].reverse()] };
  }
}

const act = (s: MugioState, a: MugioAction, seat = 0) => ok(applyAction(s, a, seat));

/** 人の番は CPU と同じ考え方で進めて、最後まで遊ぶ */
function playOut(s: MugioState): MugioState {
  let guard = 0;
  while (!s.result && guard++ < 10000) {
    s = act(s, { type: cpuWantsDraw(s) ? "draw" : "stop" }, getTurn(s));
  }
  return s;
}

/** カードの枚数がどこにも消えたり増えたりしていない */
function checkCards(s: MugioState) {
  const all = [...s.bag, ...s.used, ...s.table.field, ...s.table.floor];
  for (const k of KINDS) assert.equal(all.filter((c) => c === k).length, BAG[k], `${k} の枚数`);
}

test("人数：人と CPU を合わせて2〜4人", () => {
  assert.deepEqual(cpuRange(1), [1, 3]);
  assert.deepEqual(cpuRange(2), [0, 2]);
  assert.deepEqual(cpuRange(4), [0, 0]);
  assert.equal(clampCpus(5, 1), 3);
  assert.equal(clampCpus(undefined, 3), 1);
  assert.equal(clampRounds(9), 4);
  assert.equal(clampRounds(5), 5);
  const s = createInitialState({ cpus: 3, rounds: 3 }, 7, 1, [""]);
  assert.equal(s.players.length, 4);
  assert.equal(s.players.filter((p) => p.seat === null).length, 3);
  assert.equal(s.players.find((p) => p.seat === 0)!.name, "豆柴");
});

test("おやつをめくって持ち帰ると点数になる", () => {
  let s = make(["cookie", "jerky", "bone"]);
  assert.equal(canStop(s.table), false);
  assert.equal(applyAction(s, { type: "stop" }, 0).ok, false);
  s = act(s, { type: "draw" });
  s = act(s, { type: "draw" });
  assert.deepEqual(s.table.field, ["cookie", "jerky"]);
  assert.equal(stake(s.table), 5);
  s = act(s, { type: "stop" });
  assert.equal(s.table.scores[0], 5);
});

test("カラス2羽で、場のおやつが床に落ち、次に持ち帰った人がもらえる", () => {
  // 人 → CPU の順。人が落とし、CPU がめくって持ち帰る
  let s = make(["feast", "crow", "jerky", "crow", "bone", "bone"], { cpus: 1 });
  s = act(s, { type: "draw" });
  s = act(s, { type: "draw" });
  s = act(s, { type: "draw" });
  assert.equal(s.table.turn, 0);
  s = act(s, { type: "draw" });
  const bust = s.log.findIndex((e) => e.t === "bust");
  assert.ok(bust > 0);
  const t = tableAt(s, bust + 1);
  assert.deepEqual(t.floor, ["feast", "jerky"]);
  assert.equal(t.scores[0], 0);
  // CPU の番に移っている。CPU は床の分も持ち帰る
  const bank = s.log.find((e, i) => i > bust && e.t === "bank");
  if (bank && bank.t === "bank") assert.ok(bank.points >= 8);
});

test("むぎおが先にいると、あとから来たカラスを追い払う。使わなければ2点", () => {
  let s = make(["mugio", "crow", "crow", "bone"]);
  s = act(s, { type: "draw" });
  s = act(s, { type: "draw" });
  assert.ok(s.log.some((e) => e.t === "chase"));
  assert.deepEqual(s.table.field, []);
  s = act(s, { type: "draw" });
  s = act(s, { type: "draw" });
  assert.deepEqual(s.table.field, ["crow", "bone"]);

  let u = make(["mugio", "cookie"]);
  u = act(u, { type: "draw" });
  u = act(u, { type: "draw" });
  u = act(u, { type: "stop" });
  assert.equal(u.table.scores[0], 2 + MUGIO_BONUS);
});

test("カラスがいるときにむぎおが来ても、カラスを追い払う", () => {
  let s = make(["crow", "mugio", "crow", "cookie"]);
  s = act(s, { type: "draw" });
  s = act(s, { type: "draw" });
  assert.deepEqual(s.table.field, []);
  s = act(s, { type: "draw" });
  s = act(s, { type: "draw" });
  assert.equal(s.table.turn, 0, "カラスは1羽だけなので、まだ番は続く");
  assert.deepEqual(s.table.field, ["crow", "cookie"]);
});

test("番は点数の多い人から。同点なら席順で、最初の人が1周ごとにずれる", () => {
  assert.deepEqual(roundOrder([0, 0, 0], 1), [0, 1, 2]);
  assert.deepEqual(roundOrder([0, 0, 0], 2), [1, 2, 0]);
  assert.deepEqual(roundOrder([5, 9, 2, 9], 1), [1, 3, 0, 2]);
  assert.deepEqual(roundOrder([5, 9, 2, 9], 2), [1, 3, 0, 2]);
  assert.deepEqual(roundOrder([5, 9, 2, 9], 3), [3, 1, 0, 2]);
  // 実際の対局でも、周の始めの点数の順になっている
  const s = playOut(createInitialState({ cpus: 3, rounds: 5 }, 9, 1, []));
  s.log.forEach((e, i) => {
    if (e.t !== "turn") return;
    const t = tableAt(s, i);
    if (t.order.length === 0 || t.order.indexOf(t.turn) === t.order.length - 1) {
      assert.deepEqual(e.order, roundOrder(t.scores, e.round));
      assert.equal(e.by, e.order[0]);
    }
  });
});

test("自分の番でなければ操作できない", () => {
  const s = createInitialState({ cpus: 0, rounds: 3 }, 3, 2, []);
  const other = 1 - getTurn(s);
  assert.equal(applyAction(s, { type: "draw" }, other).ok, false);
  assert.equal(applyAction(s, { type: "play" } as unknown as MugioAction, getTurn(s)).ok, false);
});

test("全員が決まった回数ずつ番をしたら終わり。点数がいちばんの人の勝ち", () => {
  for (const [humans, cpus] of [[1, 1], [1, 3], [2, 1], [4, 0]]) {
    for (const rounds of [3, 5]) {
      for (let seed = 1; seed <= 30; seed++) {
        const s = playOut(createInitialState({ cpus, rounds }, seed, humans, []));
        assert.ok(s.result);
        const turns = s.log.filter((e) => e.t === "turn").length;
        assert.equal(turns, rounds * (humans + cpus));
        const best = Math.max(...s.table.scores);
        assert.deepEqual(s.result!.winners, s.table.scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0));
        // できごとをたどった様子と、今の様子が同じ
        assert.deepEqual(tableAt(s, s.log.length), s.table);
        checkCards(s);
        assert.ok(bagLeft(s.table) === s.bag.length);
        for (const seat of winnerSeats(s)) assert.ok(s.result!.winners.includes(posOfSeat(s, seat)));
      }
    }
  }
});

test("同じシード・同じ操作なら同じ結果（どの端末でも同じ）", () => {
  const a = playOut(createInitialState({ cpus: 2, rounds: 4 }, 42, 1, []));
  const b = playOut(createInitialState({ cpus: 2, rounds: 4 }, 42, 1, []));
  assert.deepEqual(a, b);
});

test("袋が空になったら、使い終わったカードを混ぜて戻す", () => {
  let s = createInitialState({ cpus: 0, rounds: 5 }, 5, 2, []);
  s = playOut(s);
  const refills = s.log.filter((e) => e.t === "refill").length;
  assert.ok(refills >= 1, "5回ずつ2人なら一度は袋が空になる");
});

done();

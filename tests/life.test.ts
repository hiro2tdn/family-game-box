import assert from "node:assert/strict";
import {
  applyAction,
  clampCpus,
  cpuRange,
  createInitialState,
  getTurn,
  GOAL,
  GOAL_BONUS,
  jumpTo,
  JOBS,
  posOfSeat,
  SQUARES,
  START_MONEY,
  step,
  tableAt,
  winnerSeats,
} from "../src/games/life/engine";
import type { LifeState, Table } from "../src/games/life/types";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): LifeState {
  if (!r.ok) throw new Error(`操作が拒否されました: ${r.reason}`);
  return r.state;
}

function playOut(s: LifeState): LifeState {
  let guard = 0;
  while (!s.result && guard++ < 10000) s = ok(applyAction(s, { type: "roll" }, getTurn(s)));
  return s;
}

const table = (over: Partial<Table> = {}): Table => ({
  money: [10, 10, 10],
  pos: [0, 0, 0],
  salary: [4, 5, 6],
  finished: [],
  turn: 0,
  over: false,
  ...over,
});

test("盤：スタートとゴールが両はしにあり、ちかみち・もどるの行き先で給料日をとばさない", () => {
  assert.equal(SQUARES[0].kind, "start");
  assert.equal(SQUARES[GOAL].kind, "goal");
  SQUARES.forEach((sq, i) => {
    if (sq.kind !== "jump") return;
    const to = jumpTo(i);
    assert.ok(to > 0 && to < GOAL);
    for (let k = Math.min(i, to) + 1; k < Math.max(i, to); k++) assert.notEqual(SQUARES[k].kind, "payday");
  });
});

test("人数：人と CPU を合わせて2〜4人。CPU の既定は4人になる人数", () => {
  assert.deepEqual(cpuRange(1), [1, 3]);
  assert.deepEqual(cpuRange(4), [0, 0]);
  assert.equal(clampCpus(undefined, 1), 3);
  assert.equal(clampCpus(undefined, 2), 2);
  assert.equal(clampCpus(9, 3), 1);
  const s = createInitialState({ cpus: 3 }, 7, 1, [""]);
  assert.equal(s.players.length, 4);
  assert.equal(s.players.find((p) => p.seat === 0)!.name, "豆柴");
  // しごとはみんな別
  assert.equal(new Set(s.players.map((p) => p.job)).size, 4);
});

test("マスのできごと：お金・お祝い・しょうしん・給料日・ゴール", () => {
  const sqOf = (kind: string) => SQUARES.findIndex((q) => q.kind === kind);
  const m = SQUARES.findIndex((q) => q.kind === "money");
  assert.equal(step(table(), { t: "land", by: 1, sq: m }).money[1], 10 + SQUARES[m].amount);
  const g = sqOf("gift");
  const a = SQUARES[g].amount;
  assert.deepEqual(step(table(), { t: "land", by: 0, sq: g }).money, [10 + 2 * a, 10 - a, 10 - a]);
  assert.equal(step(table(), { t: "land", by: 2, sq: sqOf("promote") }).salary[2], 7);
  assert.equal(step(table(), { t: "payday", by: 1 }).money[1], 15);
  const j = sqOf("jump");
  assert.equal(step(table({ pos: [j, 0, 0] }), { t: "land", by: 0, sq: j }).pos[0], jumpTo(j));
  const t = step(step(table(), { t: "goal", by: 2, rank: 0 }), { t: "goal", by: 0, rank: 1 });
  assert.deepEqual(t.finished, [2, 0]);
  assert.deepEqual(t.money, [10 + GOAL_BONUS[1], 10, 10 + GOAL_BONUS[0]]);
});

test("サイコロは1〜6。出た目だけ進み、通った給料日では給料をもらう", () => {
  const s = createInitialState({ cpus: 0 }, 11, 2, []);
  const by = s.table.turn;
  const r = ok(applyAction(s, { type: "roll" }, getTurn(s)));
  const ev = r.log.slice(s.log.length);
  const rolled = ev.find((e) => e.t === "roll")!;
  assert.ok(rolled.t === "roll" && rolled.n >= 1 && rolled.n <= 6);
  assert.equal(ev.filter((e) => e.t === "step").length, rolled.t === "roll" ? rolled.n : 0);
  // 長く遊んで、給料日を通るたびにもらっている
  const all = playOut(s);
  all.log.forEach((e, i) => {
    if (e.t === "step" && SQUARES[e.to].kind === "payday") assert.deepEqual(all.log[i + 1], { t: "payday", by: e.by });
  });
  assert.equal(by, 0);
});

test("自分の番でなければふれない", () => {
  const s = createInitialState({ cpus: 0 }, 3, 2, []);
  const other = 1 - getTurn(s);
  assert.equal(applyAction(s, { type: "roll" }, other).ok, false);
  assert.equal(applyAction(s, { type: "move" } as never, getTurn(s)).ok, false);
});

test("全員ゴールしたら終わり。お金がいちばん多い人の勝ち", () => {
  for (const [humans, cpus] of [[1, 1], [1, 3], [2, 2], [4, 0], [3, 0]]) {
    for (let seed = 1; seed <= 40; seed++) {
      const s = playOut(createInitialState({ cpus }, seed, humans, []));
      assert.ok(s.result);
      assert.equal(s.table.finished.length, humans + cpus);
      assert.ok(s.table.pos.every((p) => p === GOAL));
      const best = Math.max(...s.table.money);
      assert.deepEqual(s.result!.winners, s.table.money.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0));
      // お金の合計：始め＋給料＋マス＋ボーナス（お祝いは人のあいだで動くだけ）
      assert.deepEqual(tableAt(s, s.log.length), s.table);
      for (const seat of winnerSeats(s)) assert.ok(s.result!.winners.includes(posOfSeat(s, seat)));
      // ゴールした人の番は来ない
      s.log.forEach((e, i) => {
        if (e.t === "turn") assert.ok(!tableAt(s, i).finished.includes(e.by));
      });
    }
  }
});

test("同じシード・同じ操作なら同じ結果（どの端末でも同じ）", () => {
  const a = playOut(createInitialState({ cpus: 2 }, 42, 2, []));
  const b = playOut(createInitialState({ cpus: 2 }, 42, 2, []));
  assert.deepEqual(a, b);
  assert.equal(a.start.money[0], START_MONEY);
  assert.ok(JOBS.length >= 4);
});

done();

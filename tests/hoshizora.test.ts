import assert from "node:assert/strict";
import { applyAction, createInitialState, legalActions, positionKey, unpromoted } from "../src/games/hoshizora/engine";
import type { Cell, HoshizoraAction, HoshizoraState } from "../src/games/hoshizora/types";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

/** 盤面を文字列で指定してテスト用の状態を作る。 例: "s" = 先手サン, "S" = 後手サン */
function make(rows: string[], turn: 0 | 1 = 0, hands: [string[], string[]] = [[], []]): HoshizoraState {
  const names: Record<string, string> = { s: "sun", m: "moon", r: "rocket", c: "comet", n: "supernova" };
  const s = createInitialState();
  s.board = rows.map((row) =>
    [...row].map((ch): Cell | null =>
      ch === "." ? null : { piece: names[ch.toLowerCase()], owner: ch === ch.toLowerCase() ? 0 : 1 },
    ),
  );
  s.turn = turn;
  s.hands = hands;
  s.positions = {};
  return s;
}
const mv = (fr: number, fc: number, tr: number, tc: number): HoshizoraAction => ({
  type: "move",
  from: [fr, fc],
  to: [tr, tc],
});

function ok(r: ReturnType<typeof applyAction>): HoshizoraState {
  if (!r.ok) throw new Error(`指し手が拒否されました: ${r.reason}`);
  return r.state;
}

test("初期配置は3x4・各4枚", () => {
  const s = createInitialState();
  assert.equal(s.board.length, 4);
  assert.equal(s.board[0].length, 3);
  const count = (o: number) => s.board.flat().filter((c) => c?.owner === o).length;
  assert.equal(count(0), 4);
  assert.equal(count(1), 4);
  assert.equal(s.turn, 0);
});

test("初期局面の合法手は移動のみ", () => {
  const acts = legalActions(createInitialState());
  assert.ok(acts.length > 0);
  assert.ok(acts.every((a) => a.type === "move"));
});

test("手番違い・自駒以外・動けない先は拒否", () => {
  const s = createInitialState();
  assert.equal(applyAction(s, mv(0, 1, 1, 1), 1).ok, false); // 後手が先手番に指す
  assert.equal(applyAction(s, mv(1, 1, 2, 1), 0).ok, false); // 後手の駒を動かす
  assert.equal(applyAction(s, mv(2, 1, 3, 1), 0).ok, false); // コメットは後退不可
  assert.equal(applyAction(s, mv(3, 1, 2, 1), 0).ok, false); // 自駒の上
});

test("駒を取ると持ち駒になり、打てる", () => {
  let s = createInitialState();
  s = ok(applyAction(s, mv(2, 1, 1, 1), 0)); // コメットでコメットを取る
  assert.deepEqual(s.hands[0], ["comet"]);
  assert.equal(s.turn, 1);
  s = ok(applyAction(s, mv(0, 0, 1, 0), 1)); // 後手: ロケット前進
  s = ok(applyAction(s, { type: "drop", piece: "comet", to: [2, 0] }, 0));
  assert.deepEqual(s.hands[0], []);
  assert.equal(s.board[2][0]?.piece, "comet");
  assert.equal(applyAction(s, { type: "drop", piece: "comet", to: [2, 0] }, 1).ok, false);
});

test("コメットは相手陣1段目でスーパーノバに成り、取られると未成りで持ち駒", () => {
  let s = make(["...", "c..", "...", "..."], 0);
  s.board[1][0] = { piece: "comet", owner: 0 };
  s.board[0][1] = { piece: "sun", owner: 1 };
  s.board[3][2] = { piece: "sun", owner: 0 };
  s = ok(applyAction(s, mv(1, 0, 0, 0), 0));
  assert.equal(s.board[0][0]?.piece, "supernova");
  // 後手のサンが成り駒を取る → 後手の持ち駒は未成りのコメット
  s = ok(applyAction(s, mv(0, 1, 0, 0), 1));
  assert.deepEqual(s.hands[1], ["comet"]);
  assert.equal(unpromoted("supernova"), "comet");
});

test("スーパーノバは斜め後ろに動けない", () => {
  const s = make(["...", ".n.", "...", "s.S"], 0);
  const to = legalActions(s)
    .filter((a) => a.type === "move" && a.from[0] === 1 && a.from[1] === 1)
    .map((a) => (a.type === "move" ? `${a.to[0]},${a.to[1]}` : ""));
  assert.ok(to.includes("0,1") && to.includes("2,1"));
  assert.ok(!to.includes("2,0") && !to.includes("2,2")); // 斜め後ろ
});

test("キャッチ：王駒を取ると勝ち", () => {
  let s = make([".S.", ".r.", "...", "s.."], 0);
  s = ok(applyAction(s, mv(1, 1, 0, 1), 0));
  assert.deepEqual(s.result, { winner: 0, reason: "catch" });
  assert.equal(applyAction(s, mv(3, 0, 2, 0), 1).ok, false); // 終了後は指せない
});

test("トライ：1段目に入り、次の手で取られなければ勝ち", () => {
  let s = make(["...", ".s.", "..S", "..."], 0);
  s = ok(applyAction(s, mv(1, 1, 0, 1), 0));
  assert.equal(s.result, null); // まだ相手の応手がある
  s = ok(applyAction(s, mv(2, 2, 1, 2), 1));
  assert.deepEqual(s.result, { winner: 0, reason: "try" });
});

test("トライ：入った王駒を取り返せば続行（取ればキャッチ勝ち）", () => {
  let s = make(["...", ".s.", "..S", "..."], 0);
  s.board[0][2] = { piece: "rocket", owner: 1 }; // 後手ロケットが (0,1) を取れる
  s = ok(applyAction(s, mv(1, 1, 0, 1), 0));
  s = ok(applyAction(s, mv(0, 2, 0, 1), 1));
  assert.deepEqual(s.result, { winner: 1, reason: "catch" });
});

test("千日手：同一局面3回で引き分け", () => {
  let s = make(["S..", "...", "...", "..s"], 0);
  s.positions = {};
  // サンを往復させる
  const seq: [number, number, number, number, 0 | 1][] = [
    [3, 2, 3, 1, 0], [0, 0, 0, 1, 1], [3, 1, 3, 2, 0], [0, 1, 0, 0, 1],
  ];
  s.positions[positionKey(s)] = 1;
  for (let round = 0; round < 2; round++) {
    for (const [a, b, c, d, p] of seq) s = ok(applyAction(s, mv(a, b, c, d), p));
  }
  assert.deepEqual(s.result, { winner: null, reason: "repetition" });
});

test("ハンデ：最初から成り／ロケット追加／サン復活", () => {
  const promoted = createInitialState({ handicap: "promoted", receiver: 1 });
  assert.equal(promoted.board[1][1]?.piece, "supernova");
  assert.equal(promoted.board[2][1]?.piece, "comet");

  const rocket = createInitialState({ handicap: "extraRocket", receiver: 0 });
  assert.deepEqual(rocket.hands[0], ["rocket"]);

  let s = createInitialState({ handicap: "sunRevival", receiver: 1 });
  s.board = make([".S.", ".r.", "...", "s.."]).board;
  s.positions = {};
  s = ok(applyAction(s, mv(1, 1, 0, 1), 0));
  assert.equal(s.result, null); // 1回目は終了しない
  assert.deepEqual(s.hands[1], ["sun"]);
  assert.equal(s.revive[1], false);
  s = ok(applyAction(s, { type: "drop", piece: "sun", to: [2, 2] }, 1));
  s = ok(applyAction(s, mv(3, 0, 2, 0), 0));
  s = ok(applyAction(s, mv(2, 2, 2, 1), 1)); // 後手サン移動
  assert.equal(s.result, null);
});

test("状態はJSONで往復できる（再接続での全状態送信に使える）", () => {
  const s = ok(applyAction(createInitialState(), mv(2, 1, 1, 1), 0));
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

console.log(`\n${passed} tests passed`);

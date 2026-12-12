import assert from "node:assert/strict";
import { applyAction, createInitialState, firstPlayer, legalActions, positionKey, unpromoted } from "../src/games/inuneko/engine";
import type { Cell, InunekoAction, InunekoState } from "../src/games/inuneko/types";
import { cpuAction, internals } from "../src/games/inuneko/cpu";
import { seededRandom } from "../src/platform/random";
import { test } from "vitest";

/** 盤面を文字列で指定してテスト用の状態を作る。小文字が席0（いぬ・下側）、大文字が席1（ねこ・上側）。例: "s" = いぬの王, "S" = ねこの王。テスト名の「先手／後手」は席0／席1のこと */
function make(rows: string[], turn: 0 | 1 = 0, hands: [string[], string[]] = [[], []]): InunekoState {
  const names: Record<string, string> = { s: "king", m: "diagonal", r: "straight", c: "pup", n: "grown" };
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
const mv = (fr: number, fc: number, tr: number, tc: number): InunekoAction => ({
  type: "move",
  from: [fr, fc],
  to: [tr, tc],
});

function ok(r: ReturnType<typeof applyAction>): InunekoState {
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
  assert.equal(applyAction(s, mv(2, 1, 3, 1), 0).ok, false); // 子駒は後退不可
  assert.equal(applyAction(s, mv(3, 1, 2, 1), 0).ok, false); // 自駒の上
});

test("駒を取ると持ち駒になり、打てる", () => {
  let s = createInitialState();
  s = ok(applyAction(s, mv(2, 1, 1, 1), 0)); // 子駒で子駒を取る
  assert.deepEqual(s.hands[0], ["pup"]);
  assert.equal(s.turn, 1);
  s = ok(applyAction(s, mv(0, 0, 1, 0), 1)); // 後手: 縦横駒前進
  s = ok(applyAction(s, { type: "drop", piece: "pup", to: [2, 0] }, 0));
  assert.deepEqual(s.hands[0], []);
  assert.equal(s.board[2][0]?.piece, "pup");
  assert.equal(applyAction(s, { type: "drop", piece: "pup", to: [2, 0] }, 1).ok, false);
});

test("子駒は相手陣1段目で成長駒になり、取られると未成りで持ち駒", () => {
  let s = make(["...", "c..", "...", "..."], 0);
  s.board[1][0] = { piece: "pup", owner: 0 };
  s.board[0][1] = { piece: "king", owner: 1 };
  s.board[3][2] = { piece: "king", owner: 0 };
  s = ok(applyAction(s, mv(1, 0, 0, 0), 0));
  assert.equal(s.board[0][0]?.piece, "grown");
  // 後手の王が成り駒を取る → 後手の持ち駒は未成りの子駒
  s = ok(applyAction(s, mv(0, 1, 0, 0), 1));
  assert.deepEqual(s.hands[1], ["pup"]);
  assert.equal(unpromoted("grown"), "pup");
});

test("成長駒は斜め後ろに動けない", () => {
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
  s.board[0][2] = { piece: "straight", owner: 1 }; // 後手縦横駒が (0,1) を取れる
  s = ok(applyAction(s, mv(1, 1, 0, 1), 0));
  s = ok(applyAction(s, mv(0, 2, 0, 1), 1));
  assert.deepEqual(s.result, { winner: 1, reason: "catch" });
});

test("千日手：同一局面3回で引き分け", () => {
  let s = make(["S..", "...", "...", "..s"], 0);
  s.positions = {};
  // 王を往復させる
  const seq: [number, number, number, number, 0 | 1][] = [
    [3, 2, 3, 1, 0], [0, 0, 0, 1, 1], [3, 1, 3, 2, 0], [0, 1, 0, 0, 1],
  ];
  s.positions[positionKey(s)] = 1;
  for (let round = 0; round < 2; round++) {
    for (const [a, b, c, d, p] of seq) s = ok(applyAction(s, mv(a, b, c, d), p));
  }
  assert.deepEqual(s.result, { winner: null, reason: "repetition" });
});

test("初期配置：自陣1段目に左から斜め駒・王・縦横駒、王の前に子駒", () => {
  const s = createInitialState();
  const at = (r: number, c: number) => (s.board[r][c] ? `${s.board[r][c]!.owner}${s.board[r][c]!.piece}` : "-");
  assert.deepEqual([at(3, 0), at(3, 1), at(3, 2), at(2, 1)], ["0diagonal", "0king", "0straight", "0pup"]);
  // 後手は 180° 反転（後手から見て左から斜め駒・王・縦横駒）
  assert.deepEqual([at(0, 2), at(0, 1), at(0, 0), at(1, 1)], ["1diagonal", "1king", "1straight", "1pup"]);
  assert.deepEqual(s.hands, [[], []]);
});

test("子駒は相手陣1段目に打っても子駒のまま（打ったあとは動けない）", () => {
  let s = make(["..S", "...", "...", "s.."], 0, [["pup"], []]);
  s = ok(applyAction(s, { type: "drop", piece: "pup", to: [0, 0] }, 0));
  assert.equal(s.board[0][0]?.piece, "pup");
  s = ok(applyAction(s, mv(0, 2, 1, 2), 1));
  const fromCorner = legalActions(s).filter((a) => a.type === "move" && a.from[0] === 0 && a.from[1] === 0);
  assert.equal(fromCorner.length, 0);
});

test("駒を取りながら相手陣1段目に入った子駒も成長駒になる", () => {
  let s = make(["r.S", "c..", "...", "..s"], 0);
  s.board[0][0] = { piece: "straight", owner: 1 };
  s = ok(applyAction(s, mv(1, 0, 0, 0), 0));
  assert.equal(s.board[0][0]?.piece, "grown");
  assert.deepEqual(s.hands[0], ["straight"]);
});

test("同じ列に子駒を2枚置ける（二歩の反則なし）", () => {
  let s = make(["..S", "...", "c..", "..s"], 0, [["pup"], []]);
  s = ok(applyAction(s, { type: "drop", piece: "pup", to: [1, 0] }, 0));
  assert.equal(s.board[1][0]?.piece, "pup");
  assert.equal(s.board[2][0]?.piece, "pup");
});

test("取られる場所へ王駒を動かすのも合法で、取られたら負け", () => {
  let s = make(["..S", ".R.", "...", ".s."], 0);
  s = ok(applyAction(s, mv(3, 1, 2, 1), 0)); // 後手縦横駒の前へ
  s = ok(applyAction(s, mv(1, 1, 2, 1), 1));
  assert.deepEqual(s.result, { winner: 1, reason: "catch" });
});

test("トライ：取られる場所に入っても、相手が取らなければ勝ち", () => {
  let s = make(["..R", ".s.", "...", "..."], 0);
  s.board[2][0] = { piece: "king", owner: 1 };
  s = ok(applyAction(s, mv(1, 1, 0, 1), 0)); // 縦横駒の隣（取られる場所）
  s = ok(applyAction(s, mv(2, 0, 1, 0), 1)); // 取らずに別の手
  assert.deepEqual(s.result, { winner: 0, reason: "try" });
});

test("トライ：後手も先手陣1段目で成立する", () => {
  let s = make(["...", "...", "S..", "..s"], 1);
  s = ok(applyAction(s, mv(2, 0, 3, 0), 1));
  assert.equal(s.result, null);
  s = ok(applyAction(s, mv(3, 2, 2, 2), 0));
  assert.deepEqual(s.result, { winner: 1, reason: "try" });
});

test("千日手：持ち駒が違えば同一局面ではない", () => {
  const a = make(["S..", "...", "...", "..s"], 0, [["pup"], []]);
  const b = make(["S..", "...", "...", "..s"], 0, [[], ["pup"]]);
  const c = make(["S..", "...", "...", "..s"], 1, [["pup"], []]);
  assert.notEqual(positionKey(a), positionKey(b));
  assert.notEqual(positionKey(a), positionKey(c)); // 手番違いも別局面
});

test("先手の選択：ねこが先手なら最初の手番はねこ。ランダムはシードで決まる", () => {
  assert.equal(createInitialState(1).turn, 1);
  assert.equal(firstPlayer({ first: "dog" }, 7), 0);
  assert.equal(firstPlayer({ first: "cat" }, 8), 1);
  assert.equal(firstPlayer({ first: "random" }, 12345), firstPlayer({ first: "random" }, 12345)); // 同じシードなら同じ
  const seen = new Set([0, 1, 2, 3].map((seed) => firstPlayer({ first: "random" }, seed)));
  assert.equal(seen.size, 2); // どちらも起こりうる
});

test("状態はJSONで往復できる（再接続での全状態送信に使える）", () => {
  const s = ok(applyAction(createInitialState(), mv(2, 1, 1, 1), 0));
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

test("CPU：いつも合法手を選び、CPU どうしで決着がつく。同じシードなら同じ手", () => {
  // 強い CPU は1手ごとに深く読むので重い。強い CPU は1局だけ、ほかは強さ0・1で指す。
  // 同じ手かどうか（2回目の計算）は、強い CPU では最初の数手だけ確かめる
  for (const [game, level] of [[0, 2], [1, 1], [2, 0]] as const) {
    let s = createInitialState(game % 2 === 0 ? 0 : 1);
    let n = 0;
    while (!s.result && n < 300) {
      const a = cpuAction(s, s.turn, game * 1000 + n, level);
      if (level < 2 || n < 6) assert.deepEqual(a, cpuAction(s, s.turn, game * 1000 + n, level));
      const r = applyAction(s, a, s.turn);
      if (!r.ok) throw new Error(r.reason);
      s = r.state;
      n++;
    }
    assert.ok(s.result);
  }
});

test("CPU：相手の王を取れるときは取る", () => {
  // 席0の前後左右に動ける駒（r）が、席1の王（S）の真下にいる
  const s = make(["..S", "..r", "...", "s.."], 0);
  assert.deepEqual(cpuAction(s, 0, 3), { type: "move", from: [1, 2], to: [0, 2] });
});

test("CPU：王を取られる手は指さない（逃げる）", () => {
  // 席1の王（S）の真下に、席0の前後左右に動ける駒（r）。席1の番
  const s = make(["S..", "r..", "...", "..s"], 1);
  const a = cpuAction(s, 1, 9);
  const r = applyAction(s, a, 1);
  if (!r.ok) throw new Error(r.reason);
  // 次の席0の手で王が取られない
  for (const b of legalActions(r.state)) {
    const r2 = applyAction(r.state, b, 0);
    assert.ok(!r2.ok || r2.state.result?.winner !== 0 || r2.state.result.reason !== "catch");
  }
});

test("CPU の中の盤：指せる手と、指したあとの局面・勝敗が、エンジンと同じ", () => {
  const key = (a: InunekoAction) => JSON.stringify(a);
  for (let game = 0; game < 40; game++) {
    const rand = seededRandom(game + 1);
    let s = createInitialState((game % 2) as 0 | 1);
    for (let n = 0; n < 120 && !s.result; n++) {
      const legal = legalActions(s);
      assert.deepEqual(internals.moves(s).map(key).sort(), legal.map(key).sort());
      const a = legal[Math.floor(rand() * legal.length)];
      const r = applyAction(s, a, s.turn);
      if (!r.ok) throw new Error(r.reason);
      const q = internals.play(s, a);
      assert.ok(q);
      const winner = r.state.result ? (r.state.result.winner ?? 2) : -1;
      assert.equal(q!.winner, winner);
      if (!r.state.result) assert.equal(q!.key, positionKey(r.state));
      s = r.state;
    }
  }
});

test("CPU：トライで勝てるときは、王を奥の段へ進めて勝つ", () => {
  // 席0の番。席0の王（s）は奥の段のすぐ手前、席1の王（S）は遠くて追いつけない
  const s = make(["...", "s..", "...", "..S"], 0);
  const r = applyAction(s, cpuAction(s, 0, 1), 0);
  if (!r.ok) throw new Error(r.reason);
  // 次に席1がどう指しても、トライで席0の勝ち
  for (const b of legalActions(r.state)) {
    const r2 = applyAction(r.state, b, 1);
    if (!r2.ok) throw new Error(r2.reason);
    assert.deepEqual(r2.state.result, { winner: 0, reason: "try" });
  }
});


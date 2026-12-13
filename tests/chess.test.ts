import assert from "node:assert/strict";
import { test } from "vitest";
import { rules, stepsFrom, type ChessState, type Kind, type Piece } from "../src/games/chess/rules";

/** "e2" のような名前をマスの番号に（席0 が下＝1段目） */
const sq = (name: string) => (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

function go(s: ChessState, ...ms: string[]): ChessState {
  for (const m of ms) {
    const r = rules.applyAction(s, { type: "move", from: sq(m.slice(0, 2)), to: sq(m.slice(2, 4)) }, s.turn);
    if (!r.ok) throw new Error(`${m}：${r.reason}`);
    s = r.state;
  }
  return s;
}
const start = () => rules.createInitialState({}, 1, 2, []);
const kindAt = (s: ChessState, name: string): Kind | undefined => s.board[sq(name)]?.kind;

/** コマを置いただけの盤（キャスリングなし） */
function custom(pieces: Record<string, [number, Kind]>, turn = 0): ChessState {
  const board: Piece[] = Array(64).fill(null);
  for (const [k, [seat, kind]] of Object.entries(pieces)) board[sq(k)] = { seat, kind };
  return { ...start(), board, turn, castle: [[false, false], [false, false]] };
}

test("最初は20通りの手がある", () => {
  const s = start();
  const n = s.board.reduce((acc, p, i) => acc + (p?.seat === 0 ? stepsFrom(s, i).length : 0), 0);
  assert.equal(n, 20);
});

test("一番早いチェックメイトで、後の人が勝つ", () => {
  const s = go(start(), "f2f3", "e7e5", "g2g4", "d8h4");
  assert.deepEqual(rules.getResult(s), { winner: 1, reason: "青がチェックメイト" });
});

test("キングがねらわれる手は指せない", () => {
  const s = go(start(), "e2e4", "d7d5", "e4d5", "d8d5", "a2a3", "d5e5");
  // チェックされているので、関係ないポーンは動かせない
  const r = rules.applyAction(s, { type: "move", from: sq("h2"), to: sq("h3") }, 0);
  assert.equal(r.ok, false);
  assert.equal(s.check, true);
});

test("キャスリング：キングが2マス動き、ルークが反対側に来る。動いたあとはできない", () => {
  let s = go(start(), "e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6");
  const t = go(s, "e1g1");
  assert.equal(kindAt(t, "g1"), "K");
  assert.equal(kindAt(t, "f1"), "R");
  assert.equal(kindAt(t, "h1"), undefined);
  s = go(s, "e1f1", "a7a6", "f1e1", "a6a5");
  assert.equal(rules.applyAction(s, { type: "move", from: sq("e1"), to: sq("g1") }, 0).ok, false);
});

test("チェックされたマスを通るキャスリングはできない", () => {
  const s = custom({ e1: [0, "K"], h1: [0, "R"], e8: [1, "K"], f8: [1, "R"] });
  s.castle = [[true, false], [false, false]];
  assert.equal(stepsFrom(s, sq("e1")).includes(sq("g1")), false);
});

test("アンパッサン：2マス進んだポーンを、すぐなら斜めに進んで取れる", () => {
  const s = go(start(), "e2e4", "a7a6", "e4e5", "d7d5", "e5d6");
  assert.equal(kindAt(s, "d6"), "P");
  assert.equal(kindAt(s, "d5"), undefined);
  assert.equal(s.last?.took, "P");
});

test("一番奥に着いたポーンはクイーンになる", () => {
  const s = go(custom({ a7: [0, "P"], e1: [0, "K"], h8: [1, "K"], h6: [1, "P"] }), "a7a8");
  assert.equal(kindAt(s, "a8"), "Q");
  assert.equal(s.board[sq("a8")]?.seat, 0);
});

test("ステイルメイトは引き分け", () => {
  const s = go(custom({ a8: [1, "K"], c6: [0, "K"], b5: [0, "Q"] }), "b5b6");
  assert.equal(rules.getResult(s)?.winner, null);
  assert.equal(s.end, "stalemate");
});

test("おたがいキングだけになったら引き分け", () => {
  const s = go(custom({ e1: [0, "K"], e8: [1, "K"], d2: [1, "P"] }), "e1d2");
  assert.equal(s.end, "material");
  assert.equal(rules.getResult(s)?.winner, null);
});

test("一番奥に着いたポーンは、選んだコマになる（選ばなければクイーン）", () => {
  const base = custom({ a7: [0, "P"], e1: [0, "K"], h8: [1, "K"], h6: [1, "P"] });
  const r = rules.applyAction(base, { type: "move", from: sq("a7"), to: sq("a8"), promote: "N" }, 0);
  assert.ok(r.ok);
  if (r.ok) assert.equal(kindAt(r.state, "a8"), "N");
  assert.equal(rules.applyAction(base, { type: "move", from: sq("a7"), to: sq("a8"), promote: "K" as never }, 0).ok, false);
});

test("50手ルール：おたがい50手ずつポーンが動かずコマも取られなければ引き分け", () => {
  const s = { ...custom({ e1: [0, "K"], a1: [0, "R"], e8: [1, "K"], h8: [1, "R"] }), quiet: 99 };
  const t = go(s, "a1a2");
  assert.equal(t.end, "fifty");
  assert.equal(rules.getResult(t)?.winner, null);
});

test("同じ並びが3回目になったら引き分け", () => {
  let s = start();
  s = go(s, "g1f3", "g8f6", "f3g1", "f6g8");
  assert.equal(s.winner, null, "2回目はまだ");
  s = go(s, "g1f3", "g8f6", "f3g1", "f6g8");
  assert.equal(s.end, "repeat");
});

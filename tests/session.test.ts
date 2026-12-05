/**
 * 基盤の「ゲーム＝開始オプション＋シード＋履歴」（src/platform/session.ts）のテスト。
 * ゲームモジュールの index.ts は画面（React）も読み込むので、ルールの部分だけで小さなモジュールを組み立てて使う
 */
import assert from "node:assert/strict";
import * as inuneko from "../src/games/inuneko/engine";
import * as tilt from "../src/games/tilt/engine";
import { makeSession, replay, tryAppend, type LogEntry, type Session } from "../src/platform/session";
import type { AnyGameModule } from "../src/platform/types";
import { done, test } from "./harness";

const inunekoGame = {
  createInitialState: (o: { first: "dog" | "cat" | "random" }, seed: number) => inuneko.createInitialState(inuneko.firstPlayer(o, seed)),
  applyAction: inuneko.applyAction,
  getTurn: (s: { turn: number }) => s.turn,
  getResult: (s: ReturnType<typeof inuneko.createInitialState>) => (s.result ? { winner: s.result.winner, reason: s.result.reason } : null),
} as unknown as AnyGameModule;

const tiltGame = {
  createInitialState: tilt.createInitialState,
  applyAction: tilt.applyAction,
  getTurn: () => -1,
  getResult: tilt.getResult,
} as unknown as AnyGameModule;

/** 足せるはずの操作を順に足す */
function play(game: AnyGameModule, session: Session, entries: LogEntry[]): Session {
  for (const e of entries) {
    const r = tryAppend(game, session, e);
    assert.ok(r.ok, `足せるはず：${JSON.stringify(e)}${r.ok ? "" : ` (${r.reason})`}`);
    session = r.session;
  }
  return session;
}

test("操作：合法なら履歴に足し、不正なら理由を返して履歴は変えない", () => {
  const s = makeSession("inuneko", { first: "dog" }, 1);
  const ok = tryAppend(inunekoGame, s, { kind: "action", player: 0, action: { type: "move", from: [2, 1], to: [1, 1] } });
  assert.ok(ok.ok);
  assert.equal(ok.session.log.length, 1);
  const bad = tryAppend(inunekoGame, s, { kind: "action", player: 1, action: { type: "move", from: [1, 1], to: [2, 1] } });
  assert.ok(!bad.ok);
  assert.equal(s.log.length, 0);
});

test("降参：2人なら相手の勝ち。3人以上なら降参した人以外みんなの勝ち", () => {
  const two = play(inunekoGame, makeSession("inuneko", { first: "dog" }, 1), [{ kind: "resign", player: 0 }]);
  assert.deepEqual(replay(inunekoGame, two).result, { winner: 1, reason: "降参" });
  // 自分の番でなくても降参できる
  const notMyTurn = play(inunekoGame, makeSession("inuneko", { first: "dog" }, 1), [{ kind: "resign", player: 1 }]);
  assert.equal(replay(inunekoGame, notMyTurn).result?.winner, 0);
  const three = play(tiltGame, makeSession("tilt", { course: "meadow" }, 1, 3), [{ kind: "resign", player: 1 }]);
  assert.deepEqual(replay(tiltGame, three).result, { winner: null, winners: [0, 2], reason: "降参" });
});

test("勝負がついたあとの操作・降参は足さない（遅れて届いた操作で、結果の画面が出し直しにならない）", () => {
  // 降参のあと
  const resigned = play(inunekoGame, makeSession("inuneko", { first: "dog" }, 1), [{ kind: "resign", player: 0 }]);
  const after = tryAppend(inunekoGame, resigned, { kind: "action", player: 1, action: { type: "move", from: [1, 1], to: [2, 1] } });
  assert.ok(!after.ok);
  assert.ok(!tryAppend(inunekoGame, resigned, { kind: "resign", player: 1 }).ok);
  // ころころレース：誰かがゴールしたあとに届いた、ほかの人の場所の知らせ・ゴール
  let race = makeSession("tilt", { course: "meadow" }, 1, 2);
  race = play(tiltGame, race, [
    { kind: "action", player: 0, action: { type: "ready" } },
    { kind: "action", player: 1, action: { type: "ready" } },
    { kind: "action", player: 0, action: { type: "goal", ms: 60000 } },
  ]);
  assert.equal(replay(tiltGame, race).result?.winner, 0);
  assert.ok(!tryAppend(tiltGame, race, { kind: "action", player: 1, action: { type: "pos", x: 0.5, y: 0.5 } }).ok);
  assert.ok(!tryAppend(tiltGame, race, { kind: "action", player: 1, action: { type: "goal", ms: 60100 } }).ok);
});

test("おかしな形の操作は足さない", () => {
  const s = makeSession("inuneko", { first: "dog" }, 1);
  for (const e of [null, "x", { kind: "action", player: 0 }, { kind: "action", player: 0, action: { type: "fly" } }]) {
    assert.ok(!tryAppend(inunekoGame, s, e as LogEntry).ok, JSON.stringify(e));
  }
});

test("履歴から再現：同じ開始条件と履歴なら同じ状態（JSON で送り直しても同じ）", () => {
  const s = play(inunekoGame, makeSession("inuneko", { first: "random" }, 12345), [
    { kind: "action", player: inuneko.firstPlayer({ first: "random" }, 12345), action: inuneko.legalActions(inuneko.createInitialState(inuneko.firstPlayer({ first: "random" }, 12345)))[0] },
  ]);
  const copy = JSON.parse(JSON.stringify(s)) as Session;
  assert.deepEqual(replay(inunekoGame, copy).state, replay(inunekoGame, s).state);
});

done();

/**
 * スマホが部屋のサーバーから受け取るメッセージの扱い（src/platform/online/peer.ts）のうち、
 * みんなが同時にこっそり選ぶゲームの「選んだ席」（held）と「まとめて配る」（entries）
 */
import { describe, expect, test } from "vitest";
import { createServerHandler, type ServerHandlerDeps } from "../src/platform/online/peer";
import type { ClientMessage, Match, ServerMessage } from "../src/platform/online/sync";
import { makeSession, type LogEntry } from "../src/platform/session";

function setup(match: Match) {
  const sent: ClientMessage[] = [];
  const matchRef = { current: match as Match | null };
  const noop = () => {};
  const deps: ServerHandlerDeps = {
    linkRef: { current: { send: (m: ClientMessage) => sent.push(m) } as never },
    matchRef,
    meRef: { current: 0 },
    namesRef: { current: [] },
    liveListeners: { current: new Set() },
    setRoster: noop,
    setProfiles: noop,
    addGone: noop,
    setLobby: noop,
    setMatch: (m) => {
      matchRef.current = m;
    },
    setReady: noop,
    setVotes: noop,
    toast: noop,
    addStamp: noop,
    addVote: noop,
  };
  const handle = createServerHandler(deps);
  return { sent, matchRef, handle: (m: ServerMessage) => handle(m) };
}

const pick = (player: number, value: string): LogEntry => ({ kind: "action", player, action: { type: "pick", value } });

describe("こっそり選ぶゲームのメッセージ", () => {
  const seed = 42;
  const base = (): Match => ({ session: makeSession("trust", {}, seed, 3), seats: [0, 1, 2] });

  test("選んだ席が届いたら覚え、何もなくなったら消す", () => {
    const h = setup(base());
    h.handle({ t: "held", seed, seats: [2, 1] });
    expect(h.matchRef.current!.held).toEqual([1, 2]);
    h.handle({ t: "held", seed, seats: [] });
    expect(h.matchRef.current!.held).toBeUndefined();
    // 違うゲームのものは使わない
    h.handle({ t: "held", seed: 7, seats: [1] });
    expect(h.matchRef.current!.held).toBeUndefined();
  });

  test("まとめて配られたら、手元の自分の操作を置きかえる", () => {
    const m = base();
    const h = setup({ ...m, session: { ...m.session, log: [pick(0, "grab")] }, held: [0, 1] });
    h.handle({ t: "entries", index: 0, entries: [pick(1, "share"), pick(0, "grab"), pick(2, "share")], seed });
    expect(h.matchRef.current!.session.log.map((e) => e.player)).toEqual([1, 0, 2]);
    expect(h.matchRef.current!.held).toBeUndefined();
    expect(h.sent).toHaveLength(0);
  });

  test("手元の履歴が足りなければ、送り直してもらう", () => {
    const h = setup(base());
    h.handle({ t: "entries", index: 3, entries: [pick(0, "grab")], seed });
    expect(h.sent).toEqual([{ t: "need-sync" }]);
  });

  test("ルールに合わない操作がまざっていたら、送り直してもらう", () => {
    const h = setup(base());
    h.handle({ t: "entries", index: 0, entries: [pick(0, "grab"), pick(0, "grab")], seed });
    expect(h.sent).toEqual([{ t: "need-sync" }]);
    expect(h.matchRef.current!.session.log).toHaveLength(0);
  });
});

/**
 * スマホが部屋のサーバーから受け取るメッセージの扱い（src/platform/online/peer.ts）。
 * 届いた見え方に合わせること、CPU の操作は間を置いて出すこと、「選んだ席」（held）と、だめだった操作の理由（reject）
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { CPU_DELAY_MS, createServerHandler, type ServerHandlerDeps } from "../src/platform/online/peer";
import type { ClientMessage, MatchView, ServerMessage } from "../src/platform/online/sync";

function setup(match: MatchView | null) {
  const sent: ClientMessage[] = [];
  const toasts: string[] = [];
  const resentFor: (number | undefined)[] = [];
  const matchRef = { current: match };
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
    toast: (t) => toasts.push(t),
    addStamp: noop,
    addVote: noop,
    resendActs: () => resentFor.push(matchRef.current?.step),
  };
  const h = createServerHandler(deps);
  return { sent, toasts, resentFor, matchRef, handle: (m: ServerMessage) => h.onMessage(m), dispose: h.dispose };
}

const view = (step: number, extra: Partial<MatchView> = {}): MatchView => ({
  id: 42,
  gameId: "reversi",
  options: {},
  players: 2,
  seats: [0],
  step,
  state: { step },
  result: null,
  ...extra,
});

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("ゲームが進んだ", () => {
  test("人の操作はすぐ、CPU の操作は前のものを出してから少し間を置いて出す", () => {
    const h = setup(view(0));
    h.handle({ t: "step", match: view(1) });
    expect(h.matchRef.current!.step).toBe(1);
    h.handle({ t: "step", match: view(2), cpu: true });
    h.handle({ t: "step", match: view(3) });
    expect(h.matchRef.current!.step).toBe(1);
    vi.advanceTimersByTime(CPU_DELAY_MS - 1);
    expect(h.matchRef.current!.step).toBe(1);
    vi.advanceTimersByTime(1);
    // CPU の操作のあとに届いたものは、順番を守ってすぐ続けて出す
    expect(h.matchRef.current!.step).toBe(3);
  });

  test("ゲーム全体が届いたら、待っているものは捨てる", () => {
    const h = setup(view(0));
    h.handle({ t: "step", match: view(1), cpu: true });
    h.handle({ t: "sync", match: view(5) });
    vi.advanceTimersByTime(CPU_DELAY_MS * 2);
    expect(h.matchRef.current!.step).toBe(5);
  });

  test("手元のゲームと違うゲームの続きが届いたら、送り直してもらう", () => {
    const h = setup(view(0));
    h.handle({ t: "step", match: view(1, { id: 7 }) });
    expect(h.sent).toEqual([{ t: "need-sync" }]);
    expect(h.matchRef.current!.id).toBe(42);
  });

  test("知らないゲームや、おかしな形のものは使わない", () => {
    const h = setup(view(0));
    h.handle({ t: "step", match: view(1, { gameId: "nope" }) });
    h.handle({ t: "step", match: { ...view(1), step: -1 } });
    expect(h.matchRef.current!.step).toBe(0);
  });
});

describe("こっそり選ぶゲームの「選んだ席」", () => {
  test("選んだ席が届いたら覚え、何もなくなったら消す", () => {
    const h = setup(view(0, { gameId: "auction" }));
    h.handle({ t: "held", id: 42, seats: [2, 1] });
    expect(h.matchRef.current!.held).toEqual([1, 2]);
    h.handle({ t: "held", id: 42, seats: [] });
    expect(h.matchRef.current!.held).toBeUndefined();
    // 違うゲームのものは使わない
    h.handle({ t: "held", id: 7, seats: [1] });
    expect(h.matchRef.current!.held).toBeUndefined();
  });

  test("CPU の操作を待っている間に届いたものは、その後に出す", () => {
    const h = setup(null);
    h.handle({ t: "sync", match: view(0, { gameId: "auction" }) });
    h.handle({ t: "step", match: view(1, { gameId: "auction" }), cpu: true });
    h.handle({ t: "held", id: 42, seats: [1] });
    expect(h.matchRef.current!.held).toBeUndefined();
    // みんなが同時に動くゲームは、間が半分
    vi.advanceTimersByTime(CPU_DELAY_MS / 2);
    expect(h.matchRef.current!.step).toBe(1);
    expect(h.matchRef.current!.held).toEqual([1]);
  });
});

describe("だめだった操作", () => {
  test("今のゲームの操作なら、理由を出す", () => {
    const h = setup(view(0));
    h.handle({ t: "reject", id: 42, reason: "そこには置けません" });
    h.handle({ t: "reject", id: 7, reason: "前のゲーム" });
    expect(h.toasts).toEqual(["そこには置けません"]);
  });
});

test("部屋に入り直したら、サーバーのゲームに合わせてから、届いていない操作を送り直す", () => {
  const h = setup(view(3));
  h.handle({
    t: "state",
    roster: [0],
    names: [""],
    colors: [0],
    looks: [null],
    lobby: { gameId: "reversi", options: {}, hostSeat: "random" },
    ready: { key: "", members: [] },
    match: view(5),
    votes: { id: -1, members: [] },
  });
  expect(h.resentFor).toEqual([5]);
});

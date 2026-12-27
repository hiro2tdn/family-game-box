/** 送った操作の控えと、つなぎ直したときの送り直し（src/platform/online/pending.ts） */
import { expect, test } from "vitest";
import { PendingActs } from "../src/platform/online/pending";
import type { MatchView } from "../src/platform/online/sync";

const view = (extra: Partial<MatchView> = {}): MatchView => ({
  id: 42, gameId: "reversi", options: {}, players: 2, seats: [0], step: 3, state: {}, result: null, ...extra,
});

test("届いたと分かるまで覚えておき、届いていないものだけを順に送り直す", () => {
  const p = new PendingActs();
  const a = p.make(view(), "a", true);
  const b = p.make(view(), "b", true);
  expect(b.n!).toBeGreaterThan(a.n!);
  expect(p.resend(view())).toEqual([a, b]);
  expect(p.resend(view({ acked: a.n }))).toEqual([b]);
  expect(p.resend(view({ acked: b.n }))).toEqual([]);
});

test("覚えないもの・別のゲーム・終わったゲームの操作は送り直さない", () => {
  const p = new PendingActs();
  p.make(view(), "位置", false);
  expect(p.resend(view())).toEqual([]);
  p.make(view(), "a", true);
  expect(p.resend(view({ id: 43 }))).toEqual([]);
  p.make(view(), "a", true);
  expect(p.resend(view({ result: { winner: 0, reason: "" } }))).toEqual([]);
  p.make(view(), "a", true);
  expect(p.resend(null)).toEqual([]);
});

test("番号は、サーバーに届いている番号より必ず大きい（読み込み直して時計が戻っていても）", () => {
  const acked = Date.now() + 1_000_000;
  expect(new PendingActs().make(view({ acked }), "a", true).n).toBe(acked + 1);
});

/**
 * どのゲームの盤も、席ごとの見え方（ルールの view。ほかの人の手札・山札などを隠したもの）で画面を出せるか確かめる。
 * CPU どうしで遊びながら、手ごとに全部の席の見え方で盤を描く（react-dom/server。effect は動かない）。
 * 隠した値（-1 など）で落ちないこと、React の警告（同じ key など）が出ないこと
 */
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mixSeed } from "../src/platform/random";
import { GAMES } from "../src/platform/registry";
import type { AnyGameModule } from "../src/platform/types";

const MAX_STEPS = 300;
let warnings: string[] = [];
beforeEach(() => {
  warnings = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    const text = args.map(String).join(" ");
    // サーバーで描くときだけの警告（スマホの画面では出ない）
    if (!text.includes("useLayoutEffect does nothing on the server")) warnings.push(text);
  });
});
afterEach(() => vi.restoreAllMocks());

function seatsOf(g: AnyGameModule): number {
  if (typeof g.seats === "number") return g.seats;
  return Math.max(2, Math.min(3, g.maxPlayers));
}

for (const g of GAMES) {
  test(`${g.id}: どの席の見え方でも盤を描ける`, () => {
    const players = seatsOf(g);
    const labels = Array.from({ length: players }, (_, i) => `席${i}`);
    let s = g.createInitialState(g.defaultOptions, 7, players, []);
    for (let step = 0; step < MAX_STEPS && !g.getResult(s); step++) {
      for (let seat = 0; seat < players; seat++) {
        const state = g.view ? g.view(s, seat) : s;
        try {
          renderToString(createElement(g.Board, { state, myPlayer: seat, onAction: () => {}, disabled: false, playerLabels: labels, onResign: () => {} }));
        } catch (e) {
          throw new Error(`${g.id}: ${step}手目、席${seat}の見え方で盤が描けない（${e}）`, { cause: e });
        }
        expect(warnings, `${g.id}: ${step}手目、席${seat}`).toEqual([]);
      }
      const actors = g.getActors ? g.getActors(s) : [g.getTurn(s)];
      const p = actors[step % actors.length];
      const r = g.applyAction(s, g.cpuAction!(s, p, mixSeed(7, step), 1), p);
      if (!r.ok) throw new Error(`${g.id}: CPU の手が弾かれた（${r.reason}）`);
      s = r.state;
    }
  });
}

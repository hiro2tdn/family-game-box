/** サーバーが使うルールの一覧（src/platform/rules.ts）に、画面のゲーム一覧（registry.ts）と同じゲームがそろっているか */
import { expect, test } from "vitest";
import { GAMES } from "../src/platform/registry";
import { DEFAULT_GAME_ID, RULES } from "../src/platform/rules";

test("ルールの一覧と画面のゲーム一覧が同じゲーム", () => {
  expect(RULES.map((r) => r.id).sort()).toEqual(GAMES.map((g) => g.id).sort());
});

test("ルールの一覧のゲームは、画面のゲームと同じ設定", () => {
  for (const g of GAMES) {
    const r = RULES.find((x) => x.id === g.id)!;
    expect(r.minPlayers, g.id).toBe(g.minPlayers);
    expect(r.maxPlayers, g.id).toBe(g.maxPlayers);
    expect(r.seats, g.id).toEqual(g.seats);
    expect(r.applyAction, g.id).toBe(g.applyAction);
    expect(!!r.cpuAction, g.id).toBe(!!g.cpuAction);
  }
});

test("はじめに選ばれているゲームは、一覧の最初", () => {
  expect(GAMES[0].id).toBe(DEFAULT_GAME_ID);
});

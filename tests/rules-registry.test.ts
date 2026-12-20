/** サーバーが使うルールの一覧（src/platform/rules.ts）に、画面のゲーム一覧（registry.ts）と同じゲームがそろっているか */
import { expect, test } from "vitest";
import { existsSync } from "node:fs";
import { DEFAULT_GAME, GAMES, READINGS } from "../src/platform/registry";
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

test("はじめに選ばれているゲームが一覧にある", () => {
  expect(DEFAULT_GAME.id).toBe(DEFAULT_GAME_ID);
});

test("どのゲームにも名前の読み（ひらがな）があり、一覧はその五十音順", () => {
  for (const g of GAMES) expect(READINGS[g.id], g.id).toMatch(/^[ぁ-ゖ]+$/);
  expect(Object.keys(READINGS).sort()).toEqual(GAMES.map((g) => g.id).sort());
  const readings = GAMES.map((g) => READINGS[g.id]);
  expect(readings).toEqual([...readings].sort((a, b) => a.localeCompare(b, "ja")));
});

test("どのゲームにも、ゲーム選択で出す画面の絵がある（scripts/previews.mjs で作る）", () => {
  for (const g of GAMES) expect(existsSync(new URL(`../public/previews/${g.id}.webp`, import.meta.url)), g.id).toBe(true);
});

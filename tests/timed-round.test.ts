/** 時間を計るゲームで、画面が自動で答えなかったことにするまでの時間（src/platform/ui/useTimedRound.ts） */
import { expect, test } from "vitest";
import { autoPassIn } from "../src/platform/ui/useTimedRound";

test("だれも答えていなければ、時間切れまで待つ", () => {
  expect(autoPassIn(0, 3000, null)).toBe(3000);
  expect(autoPassIn(1000, 3000, null)).toBe(2000);
  expect(autoPassIn(5000, 3000, null)).toBe(0);
});

test("だれかがもっと早く正しく答えていたら、その時間をすぎたところでやめる（同じ時間ならまだ勝てる）", () => {
  expect(autoPassIn(200, 3000, 900)).toBe(701);
  expect(autoPassIn(1500, 3000, 900)).toBe(0);
  expect(autoPassIn(0, 3000, 3000)).toBe(3000);
});

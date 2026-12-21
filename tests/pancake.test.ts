import { describe, expect, it } from "vitest";
import { catches, COUNT, dropsOf, PLATE_W, toppleAt, W } from "../src/games/pancake/rules";

describe("パンケーキタワー", () => {
  it("降ってくるパンケーキは種で決まり、遊ぶところに収まる", () => {
    const a = dropsOf(123);
    expect(a).toEqual(dropsOf(123));
    expect(a).toHaveLength(COUNT);
    for (const d of a) {
      expect(d.x - d.w / 2).toBeGreaterThanOrEqual(0);
      expect(d.x + d.w / 2).toBeLessThanOrEqual(W);
    }
    for (let i = 1; i < a.length; i++) expect(a[i].at).toBeGreaterThan(a[i - 1].at);
  });

  it("真ん中が一番上（なければお皿）の上なら受け止める", () => {
    expect(catches([], PLATE_W / 2)).toBe(true);
    expect(catches([], PLATE_W / 2 + 0.1)).toBe(false);
    expect(catches([{ dx: 10, w: 30 }], 24)).toBe(true);
    expect(catches([{ dx: 10, w: 30 }], 26)).toBe(false);
  });

  it("上の重さを支えきれない段から上が崩れる", () => {
    expect(toppleAt([{ dx: 0, w: 36 }, { dx: 10, w: 36 }])).toBe(-1);
    // 少しずつずらすと、上の重心が下の段からはみ出す
    expect(toppleAt([{ dx: 0, w: 30 }, { dx: 14, w: 30 }, { dx: 28, w: 30 }])).toBe(1);
    // お皿からはみ出すと全部
    expect(toppleAt([{ dx: 20, w: 30 }, { dx: 34, w: 30 }])).toBe(0);
  });
});

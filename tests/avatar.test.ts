import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Avatar } from "../src/platform/ui/Avatar";
import { cleanLook, cleanLooks, LOOK_PARTS, randomLook } from "../src/shared/avatar";

describe("見た目", () => {
  test("おかしな番号と足りないパーツは 0 にし、形の違うものは捨てる", () => {
    const look = cleanLook([1, 99, -1, 1.5, "2", null]);
    expect(look).toEqual([1, ...Array(LOOK_PARTS.length - 1).fill(0)]);
    for (const v of [null, undefined, {}, "x", []]) expect(cleanLook(v)).toBeNull();
    expect(cleanLooks("x")).toEqual([]);
    expect(cleanLooks([null, [2]])[0]).toBeNull();
  });

  test("おまかせは、いつも正しい番号になる", () => {
    for (const r of [0, 0.5, 0.7, 0.9999]) {
      const look = randomLook(() => r);
      expect(cleanLook(look)).toEqual(look);
    }
  });

  test("どのパーツのどの番号も絵がある（番号ごとに違う絵になる）", () => {
    LOOK_PARTS.forEach((p, i) => {
      // 色は、その色を使う髪・帽子・服を付けて比べる
      const base = LOOK_PARTS.map((q) => (q.key === "hair" || q.key === "hat" ? 1 : 0));
      const pictures = Array.from({ length: p.count }, (_, n) =>
        renderToStaticMarkup(createElement(Avatar, { look: base.map((v, j) => (j === i ? n : v)), color: "#fff" })),
      );
      expect(new Set(pictures).size, p.label).toBe(p.count);
    });
  });
});

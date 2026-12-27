/**
 * すべてのゲームで、操作してこまが置かれたり、字の数が変わったりしても、画面の部品（マス・カード・ボタン・盤など）の
 * 大きさが変わらないことを確かめる（新しいゲームも自動で入る）。
 * 一人で部屋を作って（空いた席は CPU）ゲームを始め、ゲームの中のボタンを決まった順で押していき、
 * 押す前からある部品の幅と高さが、押したあとも同じかを見る。
 * - 見る部品：見える箱（ボタン・絵・色や枠のある部品）。文字だけの部品や見えない入れ物は見ない（中の見える部品で分かる）
 * - 見ない部品：style で大きさを決めている部品（時間の棒など、わざと変わる）、別の部品に変わったもの（小さいこまが大きいこまに など）
 * - 遊ぶ人の欄・結果・メニュー・降参は基盤の部品なので押さない
 * 一覧の順で PARTS 個のテストに分けて並べて動かす（CI ではいくつかのジョブに配る：shard.ts。E2E_GAMES=名前 でそのゲームだけ）
 */
import { expect, test, type Page } from "@playwright/test";
import { runsSizesTest } from "./shard";
import { backToList, backToSelect, collectErrors, enterRoom, gamesOfPart, gameTile, openSelectedGame, startButton } from "./helpers";

/** 押す回数（ゲームごと） */
const STEPS = Number(process.env.SIZES_STEPS ?? 16);
/** いくつのテストに分けるか */
const PARTS = 18;
/** 準備で選ぶものによって画面が別になるゲーム：はじめの設定のほかに、これを選んだときも確かめる */
const ALSO: Record<string, string[]> = { 円周率チャレンジ: ["1桁ずつ答える"] };

/** 画面の部品の大きさを、場所（盤からの道筋）ごとに測る（ページの中で動く） */
function measureAll(page: Page) {
  return page.evaluate(() => {
    const board = document.querySelector(".play-board");
    const out: Record<string, { w: number; h: number; kind: string; style: string | null; text: string; name: string; moving: boolean }> = {};
    if (!board) return out;
    const name = (e: Element) => e.tagName.toLowerCase() + [...e.classList].map((c) => "." + c).join("");
    const walk = (el: Element, path: string) => {
      [...el.children].forEach((child, i) => {
        if (child.matches(".player-info, .player-chips, .result, .result-dock, .toast, .play-menu, .stamp-layer")) return;
        const cs = getComputedStyle(child);
        if (cs.display === "none") return;
        // 道筋：タグと何番目かと、最初のクラス（「置ける」「最後の手」のような様子のクラスは入れない）
        const key = `${path}/${child.tagName.toLowerCase()}${child.classList[0] ? "." + child.classList[0] : ""}:${i}`;
        const size = box(child, cs);
        // 様子のクラス（is-…・can）を除いたクラス：これが変わったら別の部品（小さいこまが大きいこまに変わった など）
        const kind = [...child.classList].filter((c) => !/^(is-|can$)/.test(c)).sort().join(" ");
        // 動きの途中（CSS の transition。残り時間のバーが縮むなど）の大きさは、まだ決まっていない
        const moving = child.getAnimations().some((a) => a.playState === "running");
        if (size) out[key] = { ...size, kind, style: child.getAttribute("style"), text: (child.textContent ?? "").trim().slice(0, 16), name: name(child), moving };
        if (!(child instanceof SVGElement)) walk(child, key);
      });
    };
    // 見える箱（ボタン・絵・色や枠のある部品）だけ。文字だけの部品や、見えない入れ物は見ない（中の見える部品で分かる）
    function box(el: Element, cs: CSSStyleDeclaration): { w: number; h: number } | null {
      if (cs.display === "inline" || cs.position === "fixed" || cs.visibility === "hidden") return null;
      if (el instanceof SVGSVGElement) return { w: Math.round(parseFloat(cs.width)), h: Math.round(parseFloat(cs.height)) };
      if (!(el instanceof HTMLElement) || el.getClientRects().length === 0) return null;
      const visible =
        el.matches("button, img, canvas, input, [role=button]") ||
        (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent") ||
        cs.backgroundImage !== "none" ||
        parseFloat(cs.borderTopWidth) + parseFloat(cs.borderLeftWidth) > 0 ||
        cs.boxShadow !== "none";
      return visible ? { w: el.offsetWidth, h: el.offsetHeight } : null;
    }
    walk(board, "");
    return out;
  });
}

type Sizes = Awaited<ReturnType<typeof measureAll>>;

/**
 * 盤の中の動き（部品の出し入れ・字や様子の変化）が quiet ミリ秒止まるまで待つ（長くても max ミリ秒）。
 * 決まった時間だけ待つより、すぐ落ち着くゲームでは早く次へ進める
 */
function settle(page: Page, quiet: number, max: number) {
  return page.evaluate(
    ([quiet, max]) =>
      new Promise<void>((done) => {
        const board = document.querySelector(".play-board") ?? document.body;
        let timer = setTimeout(finish, quiet);
        const limit = setTimeout(finish, max);
        const observer = new MutationObserver(() => {
          clearTimeout(timer);
          timer = setTimeout(finish, quiet);
        });
        observer.observe(board, { subtree: true, childList: true, attributes: true, characterData: true });
        function finish() {
          observer.disconnect();
          clearTimeout(timer);
          clearTimeout(limit);
          done();
        }
      }),
    [quiet, max] as const,
  );
}

/** 前と同じ場所にある部品で、大きさが変わったもの */
function compare(before: Sizes, after: Sizes): string[] {
  const out: string[] = [];
  for (const [key, a] of Object.entries(after)) {
    const b = before[key];
    if (!b) continue;
    if (a.style !== b.style) continue; // style で大きさや形を決めている部品は、わざと変えている
    if (a.kind !== b.kind) continue; // 別の部品になった
    if (a.moving || b.moving) continue; // 動きの途中で測った
    if (Math.abs(a.w - b.w) > 1 || Math.abs(a.h - b.h) > 1) {
      out.push(`${a.name} ${b.w}x${b.h} → ${a.w}x${a.h}（「${b.text}」→「${a.text}」）`);
    }
  }
  return out;
}

/** ゲームの中の、押せるボタン（基盤の部品は除く） */
function playButtons(page: Page) {
  return page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>(".play-board button:not(:disabled), .play-board [role=button]")];
    return all
      .filter((b) => !b.closest(".player-info, .player-chips, .result, .result-dock, .toast, .play-menu, .hand-resign"))
      .filter((b) => b.offsetParent && b.getClientRects().length > 0)
      .map((b) => {
        const r = b.getBoundingClientRect();
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        // 押すところに、ほかのもの（メニューなど）が重なっていないか
        const top = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null;
        return { x, y, inView: !!top && b.contains(top) };
      });
  });
}

for (let part = 0; part < PARTS; part++) {
  if (runsSizesTest(part)) {
    test(`ゲームで、操作しても部品の大きさが変わらない（${part + 1}/${PARTS}）`, async ({ page }) => {
      const errors = collectErrors(page);
      await enterRoom(page);
      const names = await gamesOfPart(page, part, PARTS);
      const runs = names.flatMap((name) => [{ name, option: "" }, ...(ALSO[name] ?? []).map((option) => ({ name, option }))]);
      const problems: string[] = [];

      for (const [i, { name, option }] of runs.entries()) {
        await gameTile(page, name).click();
        await openSelectedGame(page);
        if (option) await page.getByRole("button", { name: option, exact: true }).click();
        if (await startButton(page).isDisabled()) {
          await backToList(page);
          continue;
        }
        await test.step(name + option, async () => {
          await startButton(page).click();
          await expect(page.locator(".play-menu").getByRole("button", { name: "準備に戻る" })).toBeVisible();
          await settle(page, 200, 800); // 盤が描かれるのを待つ
          let seed = Number(process.env.SIZES_SEED ?? 7) + i; // SIZES_SEED で押す順を変えて試せる
          const found = new Set<string>();
          for (let step = 0; step < STEPS; step++) {
            const before = await measureAll(page);
            const buttons = (await playButtons(page)).filter((b) => b.inView);
            if (buttons.length > 0) {
              seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; // 決まった順（毎回同じ）
              const b = buttons[(seed >>> 16) % buttons.length];
              await page.mouse.click(b.x, b.y);
            }
            await settle(page, 150, 350);
            for (const c of compare(before, await measureAll(page))) found.add(c);
          }
          for (const c of found) problems.push(`${name}${option}：${c}`);
          // 最後の操作でゲームが決まっていたら、結果が出るのを待つ（「やめる？」を確かめている間に結果に変わると、
          // 下のメニューのボタンが入れかわって「はい」のつもりが別のボタンを押してしまう）
          await page.waitForTimeout(1000);
          await backToSelect(page);
        });
      }
      expect(errors).toEqual([]);
      expect(problems, "操作で大きさが変わった部品").toEqual([]);
    });
  }
}

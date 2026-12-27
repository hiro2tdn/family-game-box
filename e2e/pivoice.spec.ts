/**
 * 円周率ボイス：声の聞き取りをまねて（本物のマイクはテストで使えない）、一人で CPU なしで最後まで遊べることを確かめる
 */
import { expect, test } from "@playwright/test";
import { enterRoom, gameTile, openSelectedGame, startButton } from "./helpers";

test("円周率ボイスは、一人で声で遊べる（CPU は入らない）", async ({ page }) => {
  await page.addInitScript(() => {
    // 押すたびに、次のことばが聞こえる。なくなったら、何も聞こえない
    const words = ["3.1415", "９二六", "おほん", "7"];
    class Fake {
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        const word = words.shift();
        setTimeout(() => {
          if (word) this.onresult?.({ results: [[{ transcript: word }]] });
          this.onend?.();
        }, 50);
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Fake, webkitSpeechRecognition: Fake });
  });
  await enterRoom(page);
  await gameTile(page, "円周率ボイス").click();
  await openSelectedGame(page);
  await expect(page.getByText("CPU")).toHaveCount(0);
  await startButton(page).click();
  await expect(page.locator(".piv-best")).toHaveText("最高記録0桁");
  await page.locator(".piv-mic").click();
  await expect(page.locator(".piv-count strong")).toHaveText("7");
  await expect(page.locator(".piv-hearts .is-lost")).toHaveCount(1);
  // 声が聞こえないままなら、マイクは止まる
  await expect(page.locator(".piv-mic")).toHaveText("押して話す");
  // 数字のボタンでも続けられる。3回目の間違いで終わり
  await page.getByRole("button", { name: "数字のボタンで答える" }).click();
  await page.locator(".piv-key", { hasText: "5" }).click();
  await expect(page.locator(".piv-count strong")).toHaveText("8");
  await page.locator(".piv-key", { hasText: "0" }).click();
  await page.locator(".piv-key", { hasText: "0" }).click();
  await expect(page.locator(".result-title")).toHaveText("ゲーム終了");
  await expect(page.locator(".pivoice .kit-table")).toContainText("35897");
  // 声の記録とボタンの記録は別に残り、次のゲームで見える
  await expect(page.locator(".piv-mine")).toHaveText("新記録！ボタンでの最高記録 8桁");
  await page.getByRole("button", { name: "もう一度" }).click();
  await expect(page.locator(".piv-best")).toHaveText("最高記録7桁");
  await page.getByRole("button", { name: "数字のボタンで答える" }).click();
  await expect(page.locator(".piv-best")).toHaveText("ボタン最高8桁");
  for (let i = 0; i < 3; i++) await page.locator(".piv-key", { hasText: "0" }).click();
  await expect(page.locator(".piv-mine")).toHaveText("ボタンでの最高記録 8桁");
});

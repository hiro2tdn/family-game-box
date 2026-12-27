/**
 * 円周率チャレンジの「声で言う」：声の聞き取りをまねて（本物のマイクはテストで使えない）、一人で CPU なしで最後まで遊べることを確かめる
 */
import { expect, test } from "@playwright/test";
import { choiceGroup, enterRoom, gameTile, openSelectedGame, startButton } from "./helpers";

test("円周率チャレンジの「声で言う」は、一人で声で遊べる（CPU は入らない）", async ({ page }) => {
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
  await gameTile(page, "円周率チャレンジ").click();
  await openSelectedGame(page);
  // 「2つから選ぶ」の設定は、「声で言う」にすると消える
  await expect(choiceGroup(page, "一度に選ぶ桁の数")).toBeVisible();
  await choiceGroup(page, "答え方").getByRole("button", { name: "声で言う", exact: true }).click();
  await expect(choiceGroup(page, "一度に選ぶ桁の数")).toHaveCount(0);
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
  // 同じ数字を続けて素早く押しても（前の操作がサーバーから返る前でも）、2回とも数える
  await page.locator(".piv-key", { hasText: "0" }).evaluate((e: HTMLElement) => {
    e.click();
    e.click();
  });
  await expect(page.locator(".result-title")).toHaveText("ゲーム終了");
  await expect(page.locator(".pi-voice .kit-table")).toContainText("35897");
  // 声の記録とボタンの記録は別に残り、次のゲームで見える
  await expect(page.locator(".piv-mine")).toHaveText("新記録！ボタンでの最高記録 8桁");
  await page.getByRole("button", { name: "もう一度" }).click();
  await expect(page.locator(".piv-best")).toHaveText("最高記録7桁");
  await page.getByRole("button", { name: "数字のボタンで答える" }).click();
  await expect(page.locator(".piv-best")).toHaveText("ボタン最高8桁");
  for (let i = 0; i < 3; i++) await page.locator(".piv-key", { hasText: "0" }).click();
  await expect(page.locator(".piv-mine")).toHaveText("ボタンでの最高記録 8桁");
});

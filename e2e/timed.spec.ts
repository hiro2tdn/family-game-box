/**
 * 時間を計るゲーム（src/platform/ui/useTimedRound.ts）：押さずに待っていると、答えなかったことが自動で1回だけ送られ、
 * みんなを待たせたままにならずに次の回へ進む
 */
import { expect, test } from "@playwright/test";
import { collectErrors, enterRoom, gameTile, openSelectedGame, readyButton, startButton } from "./helpers";

/** 自動で送られる操作の、「答えなかった」を表すところ */
// people: 2 は、CPU がすぐに押して回が決まってしまうので、2人で遊んで2人とも待つゲーム
const GAMES: { name: string; none: string; before?: string; people?: number }[] = [
  { name: "もぐらたたき", none: '"answer":null' },
  { name: "椅子取りゲーム", none: '"chair":null' },
  { name: "絵合わせかるた", none: '"card":null' },
  { name: "たけのこニョッキ", none: '"ms":null', people: 2 },
  { name: "たたいてかぶってジャンケンポン", none: '"act":null', before: "グー" },
];

for (const { name, none, before, people } of GAMES) {
  test(`${name}：押さなければ、答えなかったことが1回だけ送られて進む`, async ({ page, browser }) => {
    const errors = collectErrors(page);
    /** 自分が送った操作（送った順） */
    const acts: string[] = [];
    /** 自動の操作のあとに、サーバーから届いたゲームの進み */
    let steps = 0;
    await page.routeWebSocket(/\/api\/rooms\//, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((m) => {
        if (String(m).includes('"t":"act"')) acts.push(String(m));
        server.send(m);
      });
      server.onMessage((m) => {
        if (acts.some((a) => a.includes(none)) && String(m).includes('"t":"step"')) steps++;
        if (String(m).includes('"t":"reject"')) errors.push(String(m));
        ws.send(m);
      });
    });
    const code = await enterRoom(page);
    const other = people === 2 ? await (await browser.newContext()).newPage() : null;
    if (other) await enterRoom(other, code);
    await gameTile(page, name).click();
    await openSelectedGame(page);
    if (other) {
      await readyButton(page).click();
      await readyButton(other).click();
    } else await startButton(page).click();
    const passes = () => acts.filter((a) => a.includes(none)).length;
    await expect(async () => {
      // 先に選ぶものがあるゲーム（ジャンケンの手）は、選べるときに選ぶ
      const b = before ? page.getByRole("button", { name: before, exact: true }) : null;
      if (b && (await b.isVisible()) && (await b.isEnabled())) await b.click();
      expect(passes()).toBeGreaterThan(0);
    }).toPass({ timeout: 45_000, intervals: [200] });
    expect(passes()).toBe(1);
    // 前の結果を見せている間に、同じ回の答えがもう一度送られない
    await page.waitForTimeout(1000);
    expect(passes()).toBe(1);
    expect(steps).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
}

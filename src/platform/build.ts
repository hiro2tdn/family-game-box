/**
 * アプリの版（vite.config.ts が作るたびに決める）。部屋に入るときに送り、サーバーの版と違えば読み込み直す。
 * テストなど、vite で作っていないときは "dev"
 */
export const BUILD_ID: string = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev";

/** 読み込み直した時刻（何度も読み込み直し続けないように） */
const RELOADED_KEY = "kazoku-game-box:reloaded-at";

/**
 * アプリが新しくなった（サーバーの版と違う）：ページを読み込み直す。1分以内に読み込み直したばかりなら、
 * 何もせず false（読み込み直しても古いままのとき、繰り返さない）
 */
export function reloadForUpdate(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

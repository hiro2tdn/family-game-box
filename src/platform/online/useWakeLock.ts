import { useEffect } from "react";

/** これだけ画面にさわらなければ、つけたままにするのをやめる（ゲームを開いたまま置き忘れても、電池がなくならないように） */
export const WAKE_IDLE_MS = 10 * 60_000;

/**
 * active の間、スマホの画面が自動で消えないようにする（考えている間や話し合いの間に消えると、接続が切れてしまうため）。
 * 使えないスマホや、電池の節約中などで断られたときは、何もしない（今までどおり消えるだけ）。
 * アプリを切り替えるとブラウザが解除するので、戻ってきたときや、画面にさわったときにまた頼む
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let asking = false;
    let stopped = false;
    let idle = 0;

    const release = () => {
      const l = lock;
      lock = null;
      void l?.release().catch(() => {});
    };
    const keep = async () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(release, WAKE_IDLE_MS);
      if (asking || (lock && !lock.released) || document.visibilityState !== "visible") return;
      asking = true;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (stopped) release();
      } catch {
        /* 断られても遊べるので無視 */
      } finally {
        asking = false;
      }
    };
    const again = () => void keep();

    again();
    document.addEventListener("visibilitychange", again);
    document.addEventListener("pointerdown", again);
    return () => {
      stopped = true;
      window.clearTimeout(idle);
      document.removeEventListener("visibilitychange", again);
      document.removeEventListener("pointerdown", again);
      release();
    };
  }, [active]);
}

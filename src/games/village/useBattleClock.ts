import { useEffect, useRef, useState } from "react";
import { TICKS_PER_SEC } from "./battle";
import { advance, LEAD_MAX, type VillageState } from "./rules";

/** 画面が先を見せる長さの上限（サーバーが1つの操作で進めるのは LEAD_MAX まで）。通信が止まったら、ここで止まって待つ */
const AHEAD_MAX = LEAD_MAX - 2;
/** 誰も操作しないとき、時刻を知らせる間かく。席0が受け持ち、届かなければ席1が少し遅れて送る */
const TICK_EVERY = 10;
const TICK_STAGGER = 5;
/** 描く間かく（ミリ秒。1秒に30回くらい） */
const FRAME_MS = 30;

/**
 * 戦いの画面の時計。届いた状態 s から、今の時刻まで同じ計算（advance）で進めたものを見せる。
 * running の間だけ進む。届いた時刻のほうが先なら合わせ、画面のほうが少し先なら、そのまま進める（がたつかないように）
 */
export function useBattleClock(s: VillageState, running: boolean, seat: number | null, sendTick: (at: number) => void) {
  const clock = useRef({ tick: s.tick, at: 0 });
  /** 見せている状態と、その1つ前のティックの状態（間をなめらかに動かす） */
  const shown = useRef({ from: s, prev: s, state: s });
  const sentAt = useRef(0);
  const [, draw] = useState(0);
  const latest = useRef({ s, running, seat, sendTick });
  latest.current = { s, running, seat, sendTick };

  /** 今の時刻（小数あり） */
  const read = (time: number) => {
    const { s, running } = latest.current;
    const c = clock.current;
    const passed = running && c.at > 0 ? ((time - c.at) / 1000) * TICKS_PER_SEC : 0;
    c.tick = Math.max(s.tick, Math.min(s.tick + AHEAD_MAX, c.tick + passed));
    c.at = time;
    return c.tick;
  };

  useEffect(() => {
    let id = 0;
    let last = 0;
    const step = (time: number) => {
      id = requestAnimationFrame(step);
      const { s, running, seat, sendTick } = latest.current;
      if (!running) {
        clock.current.at = 0;
        return;
      }
      if (time - last < FRAME_MS) return;
      last = time;
      const now = Math.floor(read(time));
      if (seat !== null && now - s.tick >= TICK_EVERY + seat * TICK_STAGGER && time - sentAt.current > 900) {
        sentAt.current = time;
        sendTick(now);
      }
      draw((k) => k + 1);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, []);

  // 新しい状態が届いたら、そこから計算し直す
  const v = shown.current;
  if (v.from !== s) shown.current = { from: s, prev: v.prev.tick === s.tick - 1 && v.prev.sides.length ? v.prev : s, state: s };
  const tick = Math.max(s.tick, Math.min(s.tick + AHEAD_MAX, clock.current.tick));
  const whole = Math.floor(tick);
  if (running && whole > shown.current.state.tick) {
    const prev = advance(shown.current.state, whole - 1);
    shown.current = { from: s, prev, state: advance(prev, whole) };
  }
  return {
    state: shown.current.state,
    prev: shown.current.prev,
    /** prev から state への途中（0〜1） */
    part: running ? Math.max(0, Math.min(1, tick - shown.current.state.tick)) : 1,
    /** 操作につける時刻 */
    now: () => Math.floor(read(performance.now())),
  };
}

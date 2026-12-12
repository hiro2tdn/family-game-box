/** 部屋の画面（OnlinePlay.tsx）で使う、通信と関係のない小さな仕組み */
import { useCallback, useEffect, useRef, useState } from "react";
import { RECONNECT_LIMIT_MS } from "./sync";

/** 盤の動きが終わってから結果を出すまでの間（ミリ秒） */
const RESULT_DELAY_MS = 700;
/** 短いお知らせを出しておく時間（ミリ秒） */
const TOAST_MS = 2200;

/** 短いお知らせ。info は普通のお知らせ（紺色）、そうでなければできない操作のエラー（赤） */
export function useToast() {
  const [message, setMessage] = useState<{ text: string; info?: boolean } | null>(null);
  const timer = useRef(0);
  const toast = useCallback((text: string, info?: boolean) => {
    setMessage({ text, info });
    // 前のお知らせを消す時計は止める（あとから出したお知らせが、すぐ消えないように）
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), TOAST_MS);
  }, []);
  return { message, toast };
}

/**
 * 結果を出す時と、結果の欄。結果は、盤の動きが終わって少ししてから（ready）、盤の下の遊ぶ人の欄の位置に重ねて出す（盤の大きさは変えない）。
 * resultKey は結果が出たゲームと手数（結果がなければ ""）。新しい結果が出たら欄を開く
 */
export function useResultTiming(resultKey: string) {
  const [boardBusy, setBoardBusy] = useState(false);
  const [ready, setReady] = useState(false);
  // 結果の欄を開いているか（閉じると1行になって、盤が全部見える。盤の大きさは変えない）
  const [open, setOpen] = useState(true);
  // 結果を出す枠（PlayerInfo）がゲームの画面にいくつあるか。ない画面では、盤の下に基盤が自分で出す
  const [slots, setSlots] = useState(0);
  const registerSlot = useCallback(() => {
    setSlots((n) => n + 1);
    return () => setSlots((n) => n - 1);
  }, []);
  useEffect(() => {
    setOpen(true);
    if (!resultKey || boardBusy) {
      setReady(false);
      return;
    }
    const id = window.setTimeout(() => setReady(true), RESULT_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [resultKey, boardBusy]);
  return { ready, open, setOpen, slots, registerSlot, setBoardBusy };
}

/** ゲーム中に人とつながらなくなったとき（lost）の、つなぎ直しを待つ残りの時間（ミリ秒） */
export function useReconnectWait(lost: boolean): number {
  const [lostAt, setLostAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!lost) {
      setLostAt(null);
      return;
    }
    setLostAt((t) => t ?? Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [lost]);
  return lostAt ? RECONNECT_LIMIT_MS - (now - lostAt) : RECONNECT_LIMIT_MS;
}

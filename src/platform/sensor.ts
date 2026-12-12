/**
 * スマホの傾きセンサー（傾けて遊ぶゲームで共通に使う）。
 * - iPhone などは、使う前に許可が要る（ボタンを押したときにしか聞けない）。ゲームの prepare（ゲーム選択の「準備OK」「始める」）で askSensor を呼ぶ
 * - センサーがない（パソコンなど）・まだ届かないときは、画面を指（マウス）で引っぱると傾けたことになる（useTilt の drag を遊ぶところに付ける）
 */
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";

export async function askSensor(): Promise<boolean> {
  const D = (globalThis as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  if (!D) return false;
  if (typeof D.requestPermission !== "function") return true;
  try {
    return (await D.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

/**
 * 傾き（度）。机に置いた（水平な）ときは両方 0。
 * - gamma：右の端が下がると正、左の端が下がると負
 * - beta：手前（画面の下の端）が下がる＝奥（上の端）が上がると正。縦に立てると 90
 */
export interface Tilt {
  beta: number;
  gamma: number;
}

export interface TiltOptions {
  /** 指で引っぱるとき、1px で何度傾けたことにするか（はじめは 0.4） */
  degPerPx?: number;
  /** 指で引っぱるとき、上へ引っぱると beta が増える（立てる向き）ようにする */
  upRaises?: boolean;
}

/** 傾きを読む。read() はいつ呼んでもよい（1コマごとに読む）。sensor はセンサーから値が届いているか */
export function useTilt(options: TiltOptions = {}) {
  const raw = useRef<Tilt | null>(null);
  const [sensor, setSensor] = useState(false);
  useEffect(() => {
    const on = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      raw.current = { beta: e.beta, gamma: e.gamma };
      setSensor(true);
    };
    window.addEventListener("deviceorientation", on);
    return () => window.removeEventListener("deviceorientation", on);
  }, []);

  const k = options.degPerPx ?? 0.4;
  const up = options.upRaises ?? false;
  const dragFrom = useRef<{ id: number; x: number; y: number } | null>(null);
  const dragTilt = useRef<Tilt | null>(null);
  const clamp = (v: number) => Math.max(-90, Math.min(90, v));
  const drag = {
    onPointerDown: (e: RPointerEvent) => {
      if (dragFrom.current) return;
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      dragFrom.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      dragTilt.current = { beta: 0, gamma: 0 };
    },
    onPointerMove: (e: RPointerEvent) => {
      const d = dragFrom.current;
      if (!d || d.id !== e.pointerId) return;
      const dy = e.clientY - d.y;
      dragTilt.current = { beta: clamp((up ? -dy : dy) * k), gamma: clamp((e.clientX - d.x) * k) };
    },
    onPointerUp: (e: RPointerEvent) => {
      if (dragFrom.current?.id !== e.pointerId) return;
      dragFrom.current = null;
      dragTilt.current = null;
    },
  };
  const dragHandlers = { ...drag, onPointerCancel: drag.onPointerUp };

  /** 今の傾き。指で引っぱっている間はそちらを使う */
  const read = (): Tilt => dragTilt.current ?? raw.current ?? { beta: 0, gamma: 0 };
  return { read, sensor, drag: dragHandlers };
}

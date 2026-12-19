import { useEffect, useRef, useState, type ReactNode } from "react";
import { COUNT_FROM, COUNT_STEP_MS } from "../kit/timing";
import "./kit.css";

/**
 * ゲームの始まり方（「始める」「準備OK」のあと。docs/spec/module.md の 2.1.2）。どのゲームもこのどれか（ゲームだけの始まり方は作らない）：
 * - すぐ：画面が出たらすぐ操作できる（順番のゲーム、みんなで同時に選ぶゲーム）。何も使わない
 * - 3・2・1：画面の上に 3・2・1 と出してから操作できる（速さ・タイミングを競うゲーム）。useCountdown と CountdownOverlay
 *   （GameFrame なら countdown を渡すだけ）。ラウンドごとにくり返すゲームは、ラウンドが変わるたびに数える
 * - みんなをそろえて 3・2・1：みんなの画面が開くのを待ってから数える（同時に走り出すレース）。待つ間は CountdownOverlay の waiting
 * どの始まり方でも、ゲームの画面に「スタート」「準備OK」のボタンは置かない（ゲーム選択でみんな押している）
 */

/** 3・2・1 の数え始める数と、1つ数える時間（kit/timing.ts。サーバーも使う） */
export { COUNT_FROM, COUNT_STEP_MS };
/** 数えている間のひとこと（自分の欄） */
export const COUNTDOWN_HINT = "もうすぐスタート";

/**
 * 3・2・1 を数える。数えている間は 3〜1、数えていないときは 0 を返す。
 * key ごとに1回だけ数える（ラウンドの番号などを渡すと、変わるたびにまた数える）。
 * active が false の間は数えない（途中から開いた画面や、みんなを待っている間など）。数え終わったら onGo を1回呼ぶ
 */
export function useCountdown(key: unknown, active: boolean, onGo?: () => void): number {
  const [count, setCount] = useState(0);
  const doneKey = useRef<{ key: unknown } | null>(null);
  const goRef = useRef(onGo);
  goRef.current = onGo;
  useEffect(() => {
    if (!active || (doneKey.current && doneKey.current.key === key)) return;
    doneKey.current = { key };
    setCount(COUNT_FROM);
    const begin = performance.now();
    let finished = false;
    const id = window.setInterval(() => {
      const left = COUNT_FROM - Math.floor((performance.now() - begin) / COUNT_STEP_MS);
      if (left > 0) {
        setCount(left);
        return;
      }
      window.clearInterval(id);
      finished = true;
      setCount(0);
      goRef.current?.();
    }, 50);
    return () => {
      window.clearInterval(id);
      // 数え終わる前に止まった（key が変わった等）ときは、次にまた数えられるように
      if (!finished && doneKey.current?.key === key) doneKey.current = null;
      setCount(0);
    };
  }, [key, active]);
  return count;
}

/** 3・2・1 の見せ方（全部のゲームで同じ）。ゲームの中身の上にかぶせる。count が 0 で waiting もなければ何も出さない */
export interface CountdownView {
  /** useCountdown の値 */
  count: number;
  /** みんなを待っている間のことば（みんなをそろえて数えるゲームだけ） */
  waiting?: string;
  /** 数字の下のひとこと（ラウンドや、始まる前に知っておくこと） */
  note?: ReactNode;
}

/** 3・2・1 の幕。かぶせたい部品（position: relative）の中に置く */
export function CountdownOverlay({ count, waiting, note }: CountdownView) {
  if (count <= 0 && !waiting) return null;
  return (
    <div className={"kit-countdown-overlay" + (count > 0 ? "" : " is-waiting")} aria-live="assertive">
      {count > 0 ? (
        <span className="kit-countdown" key={count}>
          {count}
        </span>
      ) : (
        <span className="kit-countdown-wait">{waiting}</span>
      )}
      {note && <span className="kit-countdown-note">{note}</span>}
    </div>
  );
}

import { useLayoutEffect, useState, type RefObject } from "react";

/** 色（--color0〜7 の番号）ごとの飲み物：オレンジ・ソーダ・いちごミルク・メロンソーダ・ぶどう・ミント・りんご・ココア */
export const DRINKS = ["オレンジジュース", "ソーダ", "いちごミルク", "メロンソーダ", "ぶどうジュース", "ミントソーダ", "りんごジュース", "ココア"] as const;

/**
 * 席ごとの色の番号（--seat{i} がどの --color{c} か）。席の色は画面の外側（プラットフォーム）が決めるので、
 * 絵の場所の CSS の値を見て調べる。分からないときは -1
 */
export function useSeatColorIndex(ref: RefObject<Element | null>, players: number): number[] {
  const [idx, setIdx] = useState<number[]>(() => Array(players).fill(-1));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const norm = (v: string) => v.trim().toLowerCase();
    const palette = Array.from({ length: 8 }, (_, c) => norm(cs.getPropertyValue(`--color${c}`)));
    const next = Array.from({ length: players }, (_, p) => palette.indexOf(norm(cs.getPropertyValue(`--seat${p}`))));
    setIdx(next);
  }, [ref, players]);
  return idx;
}

/**
 * 飲み物のしるし（すべてオリジナル。ピッチャーに付ける）。kind は色の番号（DRINKS の順）。(x, y) が真ん中、幅は 16 くらい
 */
export function DrinkArt({ kind, x, y }: { kind: number; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="var(--ink)" strokeWidth="1.2" strokeLinejoin="round">
      {kind === 0 && (
        <>
          <circle r="7" cy="1" fill="#f59a23" />
          <circle r="0.9" cx="-2.5" cy="-1" fill="#ffd08a" stroke="none" />
          <path d="M0 -6 q4 -4 7 -2 q-3 3 -7 2 z" fill="#5cb85c" />
        </>
      )}
      {kind === 1 && (
        <>
          <path d="M0 -8 C4 -3 7 0 7 3 A7 7 0 0 1 -7 3 C-7 0 -4 -3 0 -8 Z" fill="#6fb3ec" />
          <circle cx="-2" cy="3" r="1.6" fill="#fff" strokeWidth="0.8" />
          <circle cx="2.5" cy="0" r="1.1" fill="#fff" strokeWidth="0.8" />
          <circle cx="1.5" cy="5" r="0.9" fill="#fff" strokeWidth="0.8" />
        </>
      )}
      {(kind === 2 || kind < 0 || kind > 7) && (
        <>
          <path d="M-7 -3 C-7 -7 7 -7 7 -3 C7 3 2 8 0 9 C-2 8 -7 3 -7 -3 Z" fill="#ec4a5e" />
          {[
            [-3, -2],
            [2, -2],
            [0, 2],
            [-3, 3],
            [3, 3],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="0.7" fill="#ffe08a" stroke="none" />
          ))}
          <path d="M-5 -5 l2 -3 l2 2 l1 -3 l1 3 l2 -2 l2 3 z" fill="#5cb85c" />
        </>
      )}
      {kind === 3 && (
        <>
          <circle r="7.5" cy="1" fill="#9fd36a" />
          <path d="M-6 -2 q3 2 0 5 M-2 -6 q3 3 1 7 q-2 3 1 6 M3 -6 q-2 4 1 7 M6 -1 q-3 2 -1 5" fill="none" stroke="#e9f7d4" strokeWidth="0.9" />
          <path d="M0 -6.5 v-3" fill="none" stroke="#6b4423" strokeWidth="1.6" />
        </>
      )}
      {kind === 4 && (
        <>
          {[
            [-4, -3],
            [0, -3],
            [4, -3],
            [-2, 1],
            [2, 1],
            [0, 5],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="2.6" fill="#8a4fc4" />
          ))}
          <path d="M0 -6 v-3 M0 -8 q3 -2 5 0" fill="none" stroke="#5a7a2a" strokeWidth="1.4" />
        </>
      )}
      {kind === 5 && (
        <>
          <path d="M-7 6 C-8 -2 -2 -8 7 -7 C8 1 2 7 -7 6 Z" fill="#4fbf8f" />
          <path d="M-6 5 L5 -5 M-3 2 l-1 -3 M0 -1 l-1 -3 M-1 3 l3 0 M2 0 l3 0" fill="none" stroke="#e3f7ec" strokeWidth="0.9" />
        </>
      )}
      {kind === 6 && (
        <>
          <path d="M0 -3 C-4 -7 -9 -4 -8 1 C-7 6 -3 9 0 7 C3 9 7 6 8 1 C9 -4 4 -7 0 -3 Z" fill="#e9473f" />
          <path d="M0 -3 v-4" fill="none" stroke="#6b4423" strokeWidth="1.6" />
          <path d="M1 -6 q4 -3 6 0 q-3 2 -6 0 z" fill="#5cb85c" />
        </>
      )}
      {kind === 7 && (
        <>
          <path d="M-7 -3 H5 V4 A4 4 0 0 1 1 8 H-3 A4 4 0 0 1 -7 4 Z" fill="#fff" />
          <path d="M5 -1 q4 0 4 3 q0 3 -4 3" fill="none" />
          <path d="M-6 -1 H4 V3 H-6 Z" fill="#8b6440" stroke="none" />
          <path d="M-3 -6 q-1.5 -2 0 -4 M1 -6 q-1.5 -2 0 -4" fill="none" strokeWidth="1" />
        </>
      )}
    </g>
  );
}

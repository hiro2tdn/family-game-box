import { useCallback, useEffect, useRef, useState } from "react";
import { useCountdown } from "./Countdown";

/**
 * 始めの1回だけ 3・2・1 を数えるゲームの始まり方（docs/spec/module.md の 2.1.2）。
 * fresh はゲームでまだ何も起きていないか（途中から開いた画面では数えない）、active は自分が操作できるか。
 * count は GameFrame の countdown に渡す。ready になったら操作してよい
 */
export function useStartCountdown(fresh: boolean, active: boolean): { count: number; ready: boolean } {
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && active, () => setGo(true));
  return { count, ready: go || !fresh };
}

/** 回の中の段階：前の結果を見せる → 前置き（音楽・合図など。ないゲームもある） → 答えられる */
export type RoundPhase = "reveal" | "lead" | "live";

/** 時間切れなどで画面が自動で答えるまで、あと何ミリ秒か（beatenAt は、だれかがもっと早く正しく答えた時間） */
export function autoPassIn(elapsed: number, limitMs: number, beatenAt: number | null): number {
  // 同じ時間ならまだ引き分けになれるので、1ミリ秒すぎてから
  return Math.max(0, Math.min(limitMs, beatenAt === null ? limitMs : beatenAt + 1) - elapsed);
}

/**
 * 回ごとに「出てから答えるまでの時間」をこの画面の時計で計るゲームの、時間の流れ。
 * 前の結果 → 前置き → 答えられる、と進め、答えは1回に1つだけ送る（時間切れと、押したのが重なっても2つ送らない）。
 * 時間切れや、もう勝てなくなったときは、答えなかったこと（null）にして送る。
 * 通信が切れて届かなかった答えは、基盤が送り直す（online/pending.ts）ので、ここでは気にしない
 */
export function useTimedRound<T>(o: {
  /** 今の回（変わったら、はじめの段階から） */
  round: number | string;
  /** 進めてよいか（3・2・1 が終わっていて、ゲームも終わっていない）。false の間は "reveal" のまま */
  active: boolean;
  /** 前の結果を見せる時間（ms。見せるものがなければ 0） */
  revealMs: number;
  /** 前置きの時間（ms。省略は 0） */
  leadMs?: number;
  /** 答えられる時間（ms） */
  limitMs: number;
  /** 自分がこの回でまだ答えていなくて、答えてよい人か */
  mayAnswer: boolean;
  /** だれかが正しく答えた、一番早い時間（任意。これをすぎたらもう勝てないので、答えなかったことにする） */
  beatenAt?: number | null;
  /** 答えを送る（null は答えなかった）。ms は答えられるようになってからの時間 */
  onAnswer: (value: T | null, ms: number) => void;
}) {
  const { round, active, revealMs, leadMs = 0, limitMs, beatenAt = null } = o;
  const [at, setAt] = useState<{ round: number | string; phase: RoundPhase; time: number } | null>(null);
  useEffect(() => {
    if (!active) return;
    const enter = (phase: RoundPhase) => () => setAt({ round, phase, time: performance.now() });
    const ids = [window.setTimeout(enter("live"), revealMs + leadMs)];
    if (leadMs > 0) ids.push(window.setTimeout(enter("lead"), revealMs));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [round, active, revealMs, leadMs]);

  const now = active && at?.round === round ? at : null;
  const phase: RoundPhase = now?.phase ?? "reveal";
  const since = now?.time ?? null;
  const canAnswer = phase === "live" && o.mayAnswer;
  /** 今の段階になってからの時間（ms） */
  const elapsed = () => (since === null ? 0 : performance.now() - since);

  const sent = useRef<number | string | null>(null);
  const onAnswer = useRef(o.onAnswer);
  onAnswer.current = o.onAnswer;
  const send = useCallback(
    (value: T | null) => {
      if (!canAnswer || since === null || sent.current === round) return;
      sent.current = round;
      onAnswer.current(value, Math.round(Math.min(limitMs, performance.now() - since)));
    },
    [canAnswer, since, round, limitMs],
  );
  useEffect(() => {
    if (!canAnswer || since === null) return;
    const id = window.setTimeout(() => send(null), autoPassIn(performance.now() - since, limitMs, beatenAt));
    return () => window.clearTimeout(id);
  }, [canAnswer, since, limitMs, beatenAt, send]);

  return {
    phase,
    canAnswer,
    elapsed,
    /** 答える（答えられないときや、もう送ったあとは何もしない） */
    answer: (value: T) => send(value),
  };
}

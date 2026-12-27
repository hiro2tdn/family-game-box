import { useEffect, useState } from "react";
import { useGhosts } from "../../platform/live";
import type { BoardProps } from "../../platform/types";
import { TimeBar } from "../../platform/ui/ChallengeBoard";
import { GameFrame } from "../../platform/ui/GameFrame";
import { toPath, usePen } from "../../platform/ui/usePen";
import { useTimedRound } from "../../platform/ui/useTimedRound";
import { CHOICES, drawerOf, isOver, MAX_POINTS, MAX_STROKES, ROUND_MS, SIZE, type QuizAction, type QuizState } from "./rules";
import "./style.css";

/** 前の回の答えを見せる時間（ms） */
const REVEAL_MS = 3200;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<QuizState, QuizAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const drawer = drawerOf(s);
  const iDraw = me === drawer;
  const q = s.quiz;

  const mine = me !== null ? s.answers[me] : null;
  // 回の流れ：前の答えを見せる → 始まり（時間切れは、答えなかったことにする）
  const { phase, canAnswer, elapsed, answer } = useTimedRound<number>({
    round: s.round,
    active: !over,
    revealMs: s.last ? REVEAL_MS : 0,
    limitMs: ROUND_MS,
    mayAnswer: me !== null && !iDraw && mine === null,
    onAnswer: (choice, ms) => onAction({ type: "answer", choice, ms }),
  });
  const live = phase === "live";
  const revealing = !live && s.last !== null;

  // 残り時間
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [live]);
  const left = (live ? Math.max(0, ROUND_MS - elapsed()) : ROUND_MS) / 1000;

  // かく：指を離したら1本送る。かいている途中の線は、ほかの人にも見せる（ゴースト）
  const canDraw = live && iDraw && s.strokes.length < MAX_STROKES;
  const { pending, penProps } = usePen({ size: SIZE, maxPoints: MAX_POINTS, canDraw, onStroke: (points) => onAction({ type: "stroke", points }) });
  const ghosts = useGhosts<{ round: number; pts: number[] } | null>(iDraw && pending ? { round: s.round, pts: pending } : iDraw ? { round: s.round, pts: [] } : null);
  const ghost = ghosts[drawer];
  const ghostPts = !iDraw && live && ghost && ghost.round === s.round && Array.isArray(ghost.pts) && ghost.pts.length >= 2 ? ghost.pts : null;
  const name = (i: number) => playerLabels[i];
  let line: string;
  if (over) line = "おしまい！";
  else if (revealing && s.last) line = `答えは「${s.last.word}」`;
  else if (iDraw) line = `お題「${q.word}」をかいてね`;
  else line = `${name(drawer)}がかいています`;
  const sub =
    revealing && s.last
      ? s.last.got.length
        ? `当たり：${s.last.got.map(name).join("・")}`
        : "だれも当たらなかった"
      : live && !iDraw && mine !== null
        ? mine.choice === null
          ? "時間切れ"
          : mine.choice === q.answer
            ? "当たり！"
            : "はずれ…"
        : " ";
  const shownStrokes = revealing && s.last ? s.last.strokes : s.strokes;
  const strokeSeat = revealing && s.last ? s.last.drawer : drawer;

  return (
    <GameFrame
      className="drawquiz"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : Array.from({ length: s.players }, (_, i) => i).filter((i) => i !== drawer && s.answers[i] === null)}
      scores={s.scores}
      unit="点"
      notes={Array.from({ length: s.players }, (_, i) => (over ? undefined : i === drawer ? "かく人" : s.answers[i] !== null ? "答えた" : undefined))}
      hint={iDraw ? "お題の絵をかこう（字はなし）" : canAnswer ? "絵を見て答えを選んでね" : ""}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(s.round + 1, s.rounds)} / {s.rounds} 回目
      </p>
      <div className={"dq-line" + (iDraw && live ? " is-word" : "")} aria-live="polite">
        <span className="dq-main">{line}</span>
        <span className="dq-sub">{sub}</span>
      </div>
      <TimeBar left={left} total={ROUND_MS / 1000} />
      <svg
        {...penProps}
        className={"dq-paper" + (canDraw ? " can" : "")}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label="絵"
      >
        {shownStrokes.map((p, k) => (
          <path key={k} className={`dq-line-path seat-c${strokeSeat}`} d={toPath(p)} />
        ))}
        {pending && <path className={`dq-line-path seat-c${drawer}`} d={toPath(pending)} />}
        {ghostPts && <path className={`dq-line-path is-ghost seat-c${drawer}`} d={toPath(ghostPts)} />}
      </svg>
      <div className={"dq-choices" + (iDraw ? " is-hidden" : "")}>
        {Array.from({ length: CHOICES }, (_, k) => {
          const picked = mine ? mine.choice === k : false;
          const showRight = !iDraw && live && mine !== null && k === q.answer;
          return (
            <button
              key={k}
              type="button"
              className={"kit-btn dq-choice" + (picked ? (k === q.answer ? " is-right" : " is-wrong") : showRight ? " is-right" : "")}
              disabled={!canAnswer}
              onClick={() => answer(k)}
            >
              {q.choices[k]}
            </button>
          );
        })}
      </div>
    </GameFrame>
  );
}

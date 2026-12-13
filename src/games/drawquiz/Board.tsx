import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { useGhosts } from "../../platform/live";
import type { BoardProps } from "../../platform/types";
import { TimeBar } from "../../platform/ui/ChallengeBoard";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CHOICES, drawerOf, isOver, MAX_POINTS, MAX_STROKES, quizOf, ROUND_MS, SIZE, type QuizAction, type QuizState } from "./rules";
import "./style.css";

/** 前の回の答えを見せる時間（ms） */
const REVEAL_MS = 3200;
const MIN_STEP = 10;
const thin = (p: number[]) => (p.length / 2 > MAX_POINTS ? p.filter((_, i) => Math.floor(i / 2) % 2 === 0 || i >= p.length - 2) : p);
const toPath = (p: number[]) => {
  if (p.length === 2) return `M${p[0]} ${p[1]} l0.1 0`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length; i += 2) d += ` L${p[i]} ${p[i + 1]}`;
  return d;
};

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<QuizState, QuizAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const drawer = drawerOf(s);
  const iDraw = me === drawer;
  const q = quizOf(s.seed, s.round);

  // 回の流れ：前の答えを見せる → 始まり（この画面の時計で測る）
  const [phase, setPhase] = useState<{ round: number; live: boolean; at: number }>({ round: -1, live: false, at: 0 });
  useEffect(() => {
    if (over) return;
    setPhase({ round: s.round, live: !s.last, at: performance.now() });
    if (!s.last) return;
    const id = window.setTimeout(() => setPhase({ round: s.round, live: true, at: performance.now() }), REVEAL_MS);
    return () => window.clearTimeout(id);
  }, [s.round, over]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = !over && phase.round === s.round && phase.live;
  const revealing = !live && s.last !== null;

  // 残り時間
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(id);
  }, [live]);
  const left = live ? Math.max(0, ROUND_MS - (now - phase.at)) / 1000 : ROUND_MS / 1000;

  const mine = me !== null ? s.answers[me] : undefined;
  const canAnswer = live && me !== null && !iDraw && mine === undefined;
  const sent = useRef(-1);
  const answer = (choice: number | null) => {
    if (sent.current === s.round) return;
    sent.current = s.round;
    onAction({ type: "answer", choice, ms: Math.round(performance.now() - phase.at) });
  };
  // 時間切れ：答えなかったことにする
  useEffect(() => {
    if (!canAnswer) return;
    const id = window.setTimeout(() => answer(null), Math.max(0, ROUND_MS - (performance.now() - phase.at)));
    return () => window.clearTimeout(id);
  });

  // かく：指を離したら1本送る。かいている途中の線は、ほかの人にも見せる（ゴースト）
  const svgRef = useRef<SVGSVGElement>(null);
  const [pending, setPending] = useState<number[] | null>(null);
  const drawing = useRef(false);
  const canDraw = live && iDraw && s.strokes.length < MAX_STROKES;
  const ghosts = useGhosts<{ round: number; pts: number[] } | null>(iDraw && pending ? { round: s.round, pts: pending } : iDraw ? { round: s.round, pts: [] } : null);
  const ghost = ghosts[drawer];
  const ghostPts = !iDraw && live && ghost && ghost.round === s.round && Array.isArray(ghost.pts) && ghost.pts.length >= 2 ? ghost.pts : null;
  const at = (e: RPointerEvent): [number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    const k = (v: number) => Math.max(0, Math.min(SIZE, Math.round(v)));
    return [k(((e.clientX - r.left) / r.width) * SIZE), k(((e.clientY - r.top) / r.height) * SIZE)];
  };
  const down = (e: RPointerEvent<SVGSVGElement>) => {
    if (!canDraw) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    setPending(at(e));
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drawing.current) return;
    const [x, y] = at(e);
    setPending((p) => {
      if (!p) return [x, y];
      return Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) < MIN_STEP ? p : thin([...p, x, y]);
    });
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (pending && canDraw) onAction({ type: "stroke", points: pending });
    setPending(null);
  };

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
      : live && !iDraw && mine !== undefined
        ? mine === null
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
      actors={over ? [] : Array.from({ length: s.players }, (_, i) => i).filter((i) => i !== drawer && s.answers[i] === undefined)}
      scores={s.scores}
      unit="点"
      notes={Array.from({ length: s.players }, (_, i) => (over ? undefined : i === drawer ? "かく人" : s.answers[i] !== undefined ? "答えた" : undefined))}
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
        ref={svgRef}
        className={"dq-paper" + (canDraw ? " can" : "")}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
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
          const showRight = !iDraw && live && mine !== undefined && k === q.answer;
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

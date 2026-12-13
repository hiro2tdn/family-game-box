import { useEffect, useMemo, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { faceSeed, HINTS, isOver, PARTS, placerOf, targetsOf, type FukuwaraiAction, type FukuwaraiState, type Hint } from "./rules";
import "./style.css";

const ink = "#26324f";
const HINT_LABELS: Record<Hint, string> = { up: "↑ 上", down: "↓ 下", left: "← 左", right: "→ 右", ok: "そこ！" };
const HINT_CALLS: Record<Hint, string> = { up: "もっと上！", down: "もっと下！", left: "もっと左！", right: "もっと右！", ok: "そこ！" };
/** できた顔を見せる時間（ミリ秒） */
const FACE_MS = 3500;

function Part({ k, x, y, light }: { k: number; x: number; y: number; light?: boolean }) {
  const c = light ? "#fff" : ink;
  if (k <= 1) return <path d={`M${x - 7} ${y + 1} Q${x} ${y - 4} ${x + 7} ${y + 1}`} stroke={c} strokeWidth="2.6" fill="none" strokeLinecap="round" />;
  if (k <= 3)
    return (
      <g>
        <ellipse cx={x} cy={y} rx="5.5" ry="4" fill="#fff" stroke={ink} strokeWidth="1.6" />
        <circle cx={x} cy={y} r="2.4" fill={ink} />
      </g>
    );
  if (k === 4) return <path d={`M${x} ${y - 7} Q${x - 4} ${y + 2} ${x - 3} ${y + 3} Q${x} ${y + 5} ${x + 3} ${y + 3}`} stroke={ink} strokeWidth="1.8" fill="#f0b48a" strokeLinejoin="round" />;
  return <path d={`M${x - 9} ${y - 2} Q${x} ${y + 8} ${x + 9} ${y - 2}z`} fill="#d4463c" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />;
}
const Face = () => <ellipse cx="50" cy="66" rx="40" ry="48" fill="#f6d7b8" stroke={ink} strokeWidth="2" />;

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<FukuwaraiState, FukuwaraiAction>) {
  const over = isOver(state);
  const placer = placerOf(state);
  const me = disabled ? null : myPlayer;
  const iPlace = !over && me === placer;
  const iGuide = !over && me !== null && me !== placer;
  const k = state.placed.length;
  const targets = useMemo(() => targetsOf(faceSeed(state.seed, state.round)), [state.seed, state.round]);
  const turnKey = `${state.round}:${k}`;

  // 目かくし役：指でなぞって場所を決める
  const [cursor, setCursor] = useState<[number, number]>([50, 60]);
  const svg = useRef<SVGSVGElement>(null);
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!iPlace || !svg.current) return;
    const r = svg.current.getBoundingClientRect();
    setCursor([clamp(((e.clientX - r.left) / r.width) * 100, 0, 100), clamp(((e.clientY - r.top) / r.height) * 120, 0, 120)]);
  };
  const ghosts = useGhosts<{ key: string; x: number; y: number }>(iPlace ? { key: turnKey, x: r1(cursor[0]), y: r1(cursor[1]) } : null);
  const g = ghosts[placer];
  const seen = !iPlace && g && g.key === turnKey && typeof g.x === "number" && typeof g.y === "number" ? ([g.x, g.y] as [number, number]) : null;

  // できた顔を少しの間見せる（この画面で見ていたときだけ）
  const face = state.lastFace;
  const [showFace, setShowFace] = useState<number | null>(null);
  const seenRound = useRef(state.round);
  useEffect(() => {
    if (state.round > seenRound.current && face) setShowFace(face.round);
    seenRound.current = state.round;
  }, [state.round, face]);
  useEffect(() => {
    if (showFace === null) return;
    const id = window.setTimeout(() => setShowFace(null), FACE_MS);
    return () => window.clearTimeout(id);
  }, [showFace]);
  const showing = (showFace !== null || over) && face ? face : null;
  const showTargets = useMemo(() => (showing ? targetsOf(faceSeed(state.seed, showing.round)) : []), [showing, state.seed]);

  const hint = state.hint;
  let lead: string;
  if (showing) lead = `${playerLabels[showing.seat]}の顔：${showing.score}点！`;
  else if (iPlace) lead = `目かくし中。「${PARTS[k]}」を置こう（${k + 1} / ${PARTS.length}）`;
  else lead = `${playerLabels[placer]}が「${PARTS[k]}」を置いています。教えてあげて！`;
  return (
    <GameFrame
      className="fukuwarai"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : state.scores.map((_, i) => i)}
      scores={state.scores}
      unit="点"
      notes={state.scores.map((_, i) => (i === placer && !over ? "目かくし" : undefined))}
      hint={iPlace ? "なぞって「ここに置く」" : "ボタンで教える"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-lead">{lead}</p>
      <svg
        ref={svg}
        className={"fw-board" + (iPlace && !showing ? " is-blind" : "")}
        viewBox="0 0 100 120"
        onPointerDown={move}
        onPointerMove={(e) => e.buttons && move(e)}
        aria-label="顔"
      >
        {showing ? (
          <>
            <Face />
            {showTargets.map(([x, y], i) => (
              <circle key={`t${i}`} cx={x} cy={y} r="2" fill="#3a9a5c" opacity="0.8" />
            ))}
            {showing.placed.map(([x, y], i) => (
              <Part key={i} k={i} x={x} y={y} />
            ))}
          </>
        ) : iPlace ? (
          // 目かくし役には顔も置いたパーツも見えない。今のパーツだけ指のところに
          <Part k={k} x={cursor[0]} y={cursor[1]} light />
        ) : (
          <>
            <Face />
            {targets[k] && <circle cx={targets[k][0]} cy={targets[k][1]} r="6" fill="none" stroke="#3a9a5c" strokeWidth="1.2" strokeDasharray="2 2" />}
            {state.placed.map(([x, y], i) => (
              <Part key={i} k={i} x={x} y={y} />
            ))}
            {seen && (
              <g opacity="0.75">
                <Part k={k} x={seen[0]} y={seen[1]} />
              </g>
            )}
          </>
        )}
      </svg>
      <p key={hint?.n ?? 0} className={"kit-big fw-call" + (hint ? " is-pop" : "")} aria-live="polite">
        {hint && !showing ? HINT_CALLS[hint.hint] : ""}
      </p>
      <div className="fw-ctl">
        {iPlace ? (
          <button type="button" className="kit-btn is-primary is-big" disabled={!!showing} onClick={() => onAction({ type: "place", x: r1(cursor[0]), y: r1(cursor[1]) })}>
            ここに置く
          </button>
        ) : (
          <div className="fw-hints" style={iGuide ? undefined : { visibility: "hidden" }}>
            {HINTS.map((h) => (
              <button key={h} type="button" className={"kit-btn" + (h === "ok" ? " is-primary" : "")} disabled={!iGuide || !!showing} onClick={() => onAction({ type: "hint", hint: h })}>
                {HINT_LABELS[h]}
              </button>
            ))}
          </div>
        )}
      </div>
    </GameFrame>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const r1 = (v: number) => Math.round(v * 10) / 10;

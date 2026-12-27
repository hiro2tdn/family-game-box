import { useEffect, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { AWAY_MIN_MS, GOAL, isOver, LOOK_MAX_MS, oniOf, roundCount, TURNING_MS, type DarumaAction, type DarumaState } from "./rules";
import "./style.css";

/** 進むボタンを押している間、step を送る間かく（ミリ秒）と、1回に進む量 */
const STEP_MS = 150;
const STEP = 4;

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<DarumaState, DarumaAction>) {
  const over = isOver(state);
  const oni = oniOf(state);
  const me = disabled ? null : myPlayer;
  const iAmOni = me !== null && me === oni && !over;
  const iRun = me !== null && me !== oni && !over;
  const face = state.face;

  // おにの画面：ふりむきはじめたら少しして「見る」、見はじめたら少しして「前を向く」
  const [awayAt, setAwayAt] = useState(() => performance.now());
  useEffect(() => {
    if (!iAmOni) return;
    if (face === "away") {
      setAwayAt(performance.now());
      return;
    }
    const id = window.setTimeout(() => onAction(face === "turning" ? { type: "look" } : { type: "back" }), face === "turning" ? TURNING_MS : LOOK_MAX_MS);
    return () => window.clearTimeout(id);
  }, [iAmOni, face, onAction]);
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!iAmOni || face !== "away") return;
    const id = window.setInterval(() => setNow(performance.now()), 200);
    return () => window.clearInterval(id);
  }, [iAmOni, face]);
  const canTurn = iAmOni && face === "away" && now - awayAt >= AWAY_MIN_MS;

  // 近づく人：押している間、少しずつ進む
  const [holding, setHolding] = useState(false);
  const local = useRef(0);
  const myPos = me !== null ? state.pos[me] : 0;
  const prevPos = useRef(myPos);
  // 見つかってスタートに戻ったら合わせる
  if (myPos < prevPos.current) local.current = myPos;
  prevPos.current = myPos;
  local.current = Math.max(local.current, myPos);
  useEffect(() => {
    if (!holding || !iRun) return;
    const id = window.setInterval(() => {
      local.current = Math.min(GOAL, local.current + STEP);
      onAction({ type: "step", to: local.current });
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [holding, iRun, onAction]);
  useEffect(() => {
    if (!iRun) setHolding(false);
  }, [iRun]);

  const runners = Array.from({ length: state.players }, (_, i) => i).filter((i) => i !== oni);
  const last = state.last;
  const call = face === "away" ? "だるまさんが…" : face === "turning" ? "ころんだ！" : "見てる！";
  let note: string;
  if (over) note = "全員がおにをやりました";
  else if (last?.kind === "caught") note = `${playerLabels[last.seat]}が見つかった！ スタートへ`;
  else if (last?.kind === "goal") note = `${playerLabels[last.seat]}がおにに届いた！ 次の回へ`;
  else note = `おには${playerLabels[oni]}`;
  const hint = iAmOni ? "好きなときにふりむく" : "押している間だけ進む";
  return (
    <GameFrame
      className="daruma"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : state.pos.map((_, i) => i)}
      scores={state.points}
      unit="点"
      notes={state.pos.map((_, i) => (i === oni && !over ? "おに" : undefined))}
      hint={hint}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(state.round + 1, roundCount(state.players))} / {roundCount(state.players)} 回目・おには{playerLabels[oni]}
      </p>
      <svg className="dr-field" viewBox="0 0 100 110" aria-label={call}>
        <rect width="100" height="110" rx="6" fill="#e9f2d8" />
        <line x1="8" x2="92" y1="30" y2="30" stroke="#3a9a5c" strokeWidth="0.8" strokeDasharray="2 2" />
        {/* おに：後ろ向きは背中、ふりむくと顔 */}
        <g transform="translate(50 4)">
          <circle cx="0" cy="10" r="9" fill={face === "look" ? "#f6c9a0" : face === "turning" ? "#c9915e" : "#5b3b22"} stroke="#26324f" strokeWidth="1.5" />
          {face === "look" && (
            <>
              <circle cx="-3.5" cy="9" r="1.6" fill="#26324f" />
              <circle cx="3.5" cy="9" r="1.6" fill="#26324f" />
            </>
          )}
          {face === "turning" && <circle cx="4" cy="9" r="1.6" fill="#26324f" />}
          <rect x="-8" y="18" width="16" height="8" rx="3" fill={`var(--seat${oni})`} stroke="#26324f" strokeWidth="1.5" />
        </g>
        {runners.map((r, k) => {
          const x = 50 + (k - (runners.length - 1) / 2) * 22;
          const y = 102 - (state.pos[r] / GOAL) * 70;
          return (
            <g key={r} transform={`translate(${x} ${y})`}>
              <circle r="5" fill={`var(--seat${r})`} stroke="#26324f" strokeWidth={r === me ? 2.2 : 1.4} />
              <text y="-7" textAnchor="middle" fontSize="5.5" fill="#26324f">
                {playerLabels[r]}
              </text>
            </g>
          );
        })}
      </svg>
      <p className={"kit-big dr-call" + (face !== "away" ? " is-look" : "")} aria-live="polite">
        {over ? "" : call}
      </p>
      <p className="kit-msg">{note}</p>
      <div className="dr-ctl" style={iAmOni || iRun ? undefined : { visibility: "hidden" }}>
        {iAmOni ? (
          <button type="button" className="kit-btn is-primary is-big" disabled={!canTurn} onPointerDown={() => canTurn && onAction({ type: "turn" })}>
            {face === "away" ? "だるまさんがころんだ！" : "見ている…"}
          </button>
        ) : (
          <button
            type="button"
            className="kit-btn is-primary is-big"
            disabled={!iRun}
            onPointerDown={(e) => {
              (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
              setHolding(true);
            }}
            onPointerUp={() => setHolding(false)}
            onPointerCancel={() => setHolding(false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {holding ? "進んでいる…" : "押して進む"}
          </button>
        )}
      </div>
    </GameFrame>
  );
}

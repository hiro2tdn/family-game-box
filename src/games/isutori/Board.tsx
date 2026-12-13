import { useEffect, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { aliveOf, chairsOf, isOver, SIT_MS, stopMsOf, type IsutoriAction, type IsutoriState } from "./rules";
import "./style.css";

/** 前の回の結果を見せる時間（ms） */
const REVEAL_MS = 2800;
const R = 34;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<IsutoriState, IsutoriAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const fresh = s.round === 0 && s.picks.every((v) => v === undefined);
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && me !== null, () => setGo(true));
  const ready = go || !fresh;
  const alive = aliveOf(s);
  const chairs = chairsOf(s);

  // 回ごとの流れ：前の結果 → 音楽（止まるまで） → 座る
  const [phase, setPhase] = useState<{ round: number; kind: "reveal" | "music" | "stop"; at: number }>({ round: -1, kind: "reveal", at: 0 });
  useEffect(() => {
    if (over || !ready) return;
    const first = s.last ? REVEAL_MS : 0;
    const a = window.setTimeout(() => setPhase({ round: s.round, kind: "music", at: performance.now() }), first);
    const b = window.setTimeout(() => setPhase({ round: s.round, kind: "stop", at: performance.now() }), first + stopMsOf(s.seed, s.round));
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [s.round, over, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = phase.round === s.round ? phase.kind : "reveal";
  const mine = me !== null ? s.picks[me] : undefined;
  const meAlive = me !== null && s.outAt[me] < 0;
  const canSit = !over && now === "stop" && meAlive && mine === undefined;

  const sent = useRef(-1);
  const send = (chair: number | null, ms: number) => {
    if (sent.current === s.round) return;
    sent.current = s.round;
    onAction({ type: "sit", chair, ms: Math.round(ms) });
  };
  useEffect(() => {
    if (!canSit) return;
    const id = window.setTimeout(() => send(null, SIT_MS), Math.max(0, SIT_MS - (performance.now() - phase.at)));
    return () => window.clearTimeout(id);
  });
  // 音楽のあいだ、みんながまわる
  const [, setTick] = useState(0);
  useEffect(() => {
    if (now !== "music") return;
    let id = 0;
    const step = () => {
      setTick((n) => n + 1);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [now]);

  const revealing = s.last !== null && (over || now === "reveal");
  const shownChairs = revealing && s.last ? s.last.chairs : chairs;
  const shownAlive = revealing && s.last ? [...alive, ...s.last.outs].sort((x, y) => x - y) : alive;
  const angle = now === "music" ? ((performance.now() - phase.at) / 1000) * 1.4 : 0;
  // 椅子は内側の円、人は外側の円
  const chairPos = (k: number) => {
    const a = (k / shownChairs) * Math.PI * 2 - Math.PI / 2;
    return { x: 100 + Math.cos(a) * R, y: 100 + Math.sin(a) * R };
  };
  const personPos = (k: number, n: number) => {
    const a = (k / n) * Math.PI * 2 - Math.PI / 2 + angle;
    return { x: 100 + Math.cos(a) * 74, y: 100 + Math.sin(a) * 74 };
  };

  let line: string;
  if (over) line = alive.length === 1 ? `${playerLabels[alive[0]]}の勝ち！` : "おしまい！";
  else if (revealing && s.last) line = s.last.outs.length ? `アウト：${s.last.outs.map((p) => playerLabels[p]).join("・")}` : "みんな座れた！";
  else if (now === "music") line = "♪ 音楽が流れています…";
  else if (now === "stop") line = meAlive ? (mine === undefined ? "止まった！ 椅子をタップ！" : "座った！ みんなを待っています") : "止まった！";
  else line = " ";
  if (!over && !revealing && me !== null && !meAlive) line += "（見ています）";

  return (
    <GameFrame
      className="isutori"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : alive.filter((p) => s.picks[p] === undefined)}
      notes={s.outAt.map((o) => (o >= 0 ? "アウト" : undefined))}
      hint={canSit ? "空いている椅子をタップ！" : now === "music" ? "音楽が止まるのを待っています" : "次を待っています"}
      countdown={{ count, note: "音楽が止まったら椅子に座る" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">椅子 {shownChairs} 個・残り {shownAlive.length} 人</p>
      <p className={"is-line" + (now === "stop" && !revealing ? " is-stop" : "")} aria-live="polite">
        {line}
      </p>
      <svg className="is-field" viewBox="0 0 200 200" aria-label="椅子のまわり">
        <circle cx="100" cy="100" r="96" fill="#f4ecdc" />
        {now === "music" && (
          <g className="is-notes">
            <path d="M92 92 v-16 l14 -4 v16" fill="none" stroke="#26324f" strokeWidth="2.5" />
            <circle cx="89" cy="93" r="4" fill="#26324f" />
            <circle cx="103" cy="89" r="4" fill="#26324f" />
          </g>
        )}
        {Array.from({ length: shownChairs }, (_, k) => {
          const c = chairPos(k);
          const sat = revealing && s.last ? s.last.sat[k] : null;
          const hidden = now === "music";
          return (
            <g
              key={k}
              className={"is-chair" + (canSit ? " is-can" : "") + (sat !== null && sat !== undefined ? ` seat-c${sat}` : "")}
              transform={`translate(${c.x} ${c.y})`}
              onPointerDown={() => canSit && send(k, performance.now() - phase.at)}
              style={{ opacity: hidden ? 0.35 : 1 }}
              role="button"
              aria-label={`椅子${k + 1}`}
            >
              <circle r="17" fill="transparent" />
              <rect x="-11" y="-13" width="22" height="9" rx="3" fill="#b07a46" stroke="#26324f" strokeWidth="2" />
              <rect x="-12" y="-4" width="24" height="9" rx="3" fill={sat !== null && sat !== undefined ? "var(--seat)" : "#d9a45a"} stroke="#26324f" strokeWidth="2" />
              <path d="M-9 5 v9 M9 5 v9" stroke="#26324f" strokeWidth="2.5" strokeLinecap="round" />
              {mine && mine.chair === k && !revealing && <circle r="16" fill="none" stroke="#26324f" strokeWidth="2" strokeDasharray="4 3" />}
            </g>
          );
        })}
        {shownAlive.map((p, k) => {
          const sat = revealing && s.last ? s.last.sat.indexOf(p) : -1;
          const pos = sat >= 0 ? chairPos(sat) : personPos(k, shownAlive.length);
          const out = revealing && s.last?.outs.includes(p);
          return (
            <g key={p} className={`seat-c${p}`} transform={`translate(${pos.x} ${sat >= 0 ? pos.y - 14 : pos.y})`} opacity={out ? 0.45 : 1}>
              <circle r="9" style={{ fill: "var(--seat)" }} stroke="#26324f" strokeWidth="2" />
              <circle cx="-3" cy="-2" r="1.4" fill="#26324f" />
              <circle cx="3" cy="-2" r="1.4" fill="#26324f" />
              <path d={out ? "M-3 4 Q0 1 3 4" : "M-3 2 Q0 5 3 2"} fill="none" stroke="#26324f" strokeWidth="1.4" strokeLinecap="round" />
              {p === me && <circle r="12" fill="none" stroke="#26324f" strokeWidth="1.5" strokeDasharray="3 2" />}
            </g>
          );
        })}
      </svg>
      <div className="is-names">
        {shownAlive.map((p) => (
          <span key={p} className={`is-name seat-c${p}`}>
            {playerLabels[p]}
          </span>
        ))}
      </div>
    </GameFrame>
  );
}

import { useEffect, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { isOver, NOT_PRESSED, pressedAt, ROUND_MS, type TakenokoAction, type TakenokoState } from "./rules";
import "./style.css";

/** 前の回の結果を見せる時間と、合図の時間（ms） */
const REVEAL_MS = 2600;
const CHANT_MS = 1800;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<TakenokoState, TakenokoAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const fresh = s.round === 0 && s.presses.every((v) => v === null);
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && me !== null, () => setGo(true));
  const ready = go || !fresh;

  // 回ごとの時間の流れ：前の結果 → 合図 → 押せる（この画面の時計）
  const [phase, setPhase] = useState<{ round: number; kind: "reveal" | "chant" | "live"; at: number }>({ round: -1, kind: "reveal", at: 0 });
  useEffect(() => {
    if (over || !ready) return;
    const ids: number[] = [];
    const first = s.last ? REVEAL_MS : 0;
    setPhase({ round: s.round, kind: s.last ? "reveal" : "chant", at: performance.now() });
    ids.push(window.setTimeout(() => setPhase({ round: s.round, kind: "chant", at: performance.now() }), first));
    ids.push(window.setTimeout(() => setPhase({ round: s.round, kind: "live", at: performance.now() }), first + CHANT_MS));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [s.round, over, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = !over && phase.round === s.round && phase.kind === "live";
  const mine = me !== null ? s.presses[me] : NOT_PRESSED;
  const canPress = live && me !== null && mine === null;

  const sent = useRef(-1);
  const send = (ms: number | null) => {
    if (sent.current === s.round) return;
    sent.current = s.round;
    onAction({ type: "nyokki", ms: ms === null ? null : Math.round(ms) });
  };
  // 時間切れ：押さなかったことにする
  useEffect(() => {
    if (!canPress) return;
    const id = window.setTimeout(() => send(null), Math.max(0, ROUND_MS - (performance.now() - phase.at)));
    return () => window.clearTimeout(id);
  });

  const revealing = !live && s.last !== null && (over || phase.kind === "reveal" || phase.round !== s.round);
  // 伸びたたけのこ：結果を見せているときは前の回の順、今の回は押された順（届いた順）
  const shoots: { seat: number; n: number; bad: boolean }[] = [];
  if (revealing && s.last) {
    s.last.order.forEach((o, k) => shoots.push({ seat: o.seat, n: k + 1, bad: s.last!.together.includes(o.seat) }));
  } else {
    const pressed = s.presses.flatMap((v, seat) => (pressedAt(v) ? [{ seat, ms: v }] : [])).sort((a, b) => a.ms - b.ms);
    pressed.forEach((o, k) => shoots.push({ seat: o.seat, n: k + 1, bad: false }));
  }
  const shootOf = (p: number) => shoots.find((x) => x.seat === p);

  let line = "";
  if (over) line = "おしまい！";
  else if (revealing && s.last) {
    const losers = [...s.last.together, ...s.last.late];
    line = losers.length ? `負け：${losers.map((p) => playerLabels[p]).join("・")}` : "負けなし！";
  } else if (phase.kind === "chant" && phase.round === s.round) line = "たけのこたけのこ ニョッキッキ！";
  else if (live) line = mine === null ? "好きなときに押してね" : mine === NOT_PRESSED ? "押さなかった…" : "ニョッキ！ みんなを待っています";
  let sub = "";
  if (revealing && s.last) {
    const parts: string[] = [];
    if (s.last.together.length) parts.push(`同時：${s.last.together.map((p) => playerLabels[p]).join("・")}`);
    if (s.last.late.length) parts.push(`最後：${s.last.late.map((p) => playerLabels[p]).join("・")}`);
    sub = parts.join("　");
  }

  return (
    <GameFrame
      className="takenoko"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : s.presses.flatMap((v, p) => (v === null ? [p] : []))}
      scores={s.losses}
      unit="敗"
      hint={canPress ? "好きなときにニョッキ！" : "合図を待っています"}
      countdown={{ count, note: "同時に押すか、最後に残ったら負け" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(s.round + 1, s.rounds)} / {s.rounds} 回目
      </p>
      <div className={"tk-line" + (revealing ? " is-reveal" : "")} aria-live="polite">
        <span className="tk-main">{line}</span>
        <span className="tk-sub">{sub || " "}</span>
      </div>
      <div className="tk-field" style={{ gridTemplateColumns: `repeat(${s.players}, 1fr)` }}>
        {Array.from({ length: s.players }, (_, p) => {
          const sh = shootOf(p);
          const late = revealing && s.last?.late.includes(p);
          return (
            <div key={p} className={`tk-lane seat-c${p}`}>
              <svg viewBox="0 0 60 120" aria-label={`${playerLabels[p]}のたけのこ`}>
                <rect y="104" width="60" height="16" fill="#9a6a3c" />
                <Shoot up={sh ? 1 : 0} bad={!!sh?.bad} />
                {late && <text x="30" y="96" textAnchor="middle" className="tk-late">のこり</text>}
              </svg>
              <span className="tk-num">{sh ? `${sh.n}ニョッキ` : " "}</span>
              <span className="tk-name">{playerLabels[p]}</span>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="kit-btn is-primary is-big tk-btn"
        disabled={!canPress}
        onPointerDown={() => canPress && send(performance.now() - phase.at)}
      >
        ニョッキ！
      </button>
    </GameFrame>
  );
}

/** たけのこ（オリジナルの絵）。up=1 で地面から出る。bad は同時に出てぶつかったとき */
function Shoot({ up, bad }: { up: number; bad: boolean }) {
  return (
    <g className="tk-shoot" style={{ transform: `translateY(${up ? 0 : 70}px)` }}>
      <path d="M30 22 C38 40 44 70 44 104 H16 C16 70 22 40 30 22 Z" fill={bad ? "#c9a27a" : "#d9a45a"} stroke="#26324f" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M30 22 C26 44 24 70 24 104 M30 22 C34 44 37 70 38 104" fill="none" stroke="#26324f" strokeWidth="1.5" opacity="0.5" />
      <path d="M18 70 Q30 62 42 70 M17 86 Q30 78 43 86" fill="none" stroke="#26324f" strokeWidth="1.8" />
      <path d="M30 22 L27 12 L33 16 Z" fill="#7cb35a" stroke="#26324f" strokeWidth="1.5" strokeLinejoin="round" />
      {bad && <path d="M14 46 L22 54 M46 46 L38 54 M10 60 L18 60 M50 60 L42 60" stroke="#e0473d" strokeWidth="2.5" strokeLinecap="round" />}
    </g>
  );
}

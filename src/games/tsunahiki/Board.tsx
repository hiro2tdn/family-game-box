import { useEffect, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GOAL, goalOf, isOver, MAX_N, PULL_MS, sideOf, teamsOf, type TsunaAction, type TsunaState } from "./rules";
import "./style.css";

/** 前の回の結果を見せる時間と、「よーい」の時間（ms） */
const REVEAL_MS = 2400;
const READY_MS = 1300;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<TsunaState, TsunaAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const fresh = s.match === 0 && s.pulled === 0 && s.last === null;
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && me !== null, () => setGo(true));
  const ready = go || !fresh;

  // 回ごとの流れ：前の結果 → よーい → 引ける
  const [phase, setPhase] = useState<{ match: number; kind: "reveal" | "ready" | "live" }>({ match: -1, kind: "reveal" });
  useEffect(() => {
    if (over || !ready) return;
    const first = s.last ? REVEAL_MS : 0;
    const a = window.setTimeout(() => setPhase({ match: s.match, kind: "ready" }), first);
    const b = window.setTimeout(() => setPhase({ match: s.match, kind: "live" }), first + READY_MS);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [s.match, over, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = !over && phase.match === s.match && phase.kind === "live";
  const mySide = me !== null && !over ? sideOf(s, me) : -1;
  const canPull = live && mySide >= 0;

  // 押した数をためて、PULL_MS ごとに送る
  const taps = useRef(0);
  const matchRef = useRef(s.match);
  matchRef.current = s.match;
  const canRef = useRef(canPull);
  canRef.current = canPull;
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!canRef.current) {
        taps.current = 0;
        return;
      }
      const n = Math.min(MAX_N, taps.current);
      if (n > 0) {
        taps.current -= n;
        onAction({ type: "pull", match: matchRef.current, n });
      }
    }, PULL_MS);
    return () => window.clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [pushed, setPushed] = useState(0);

  const teams = teamsOf(s);
  const revealing = !live && s.last !== null && (over || phase.match !== s.match || phase.kind === "reveal");
  const shownGoal = revealing && s.last ? s.last.goal : goalOf(s);
  const shownPos = revealing && s.last ? (s.last.winner === 0 ? -shownGoal : shownGoal) : s.pos;
  const shownTeams = revealing && s.last ? (teamsOf({ ...s, match: s.last.match })) : teams;
  const names = (t: number[]) => t.map((p) => playerLabels[p]).join("・");

  let line: string;
  if (over) line = "おしまい！";
  else if (revealing && s.last) line = `${names(shownTeams[s.last.winner])}の勝ち！`;
  else if (phase.kind === "ready" && phase.match === s.match) line = "よーい…";
  else if (live) line = mySide >= 0 ? "引っぱれ！" : "見る番です";
  else line = " ";

  // 絵：綱と印。-GOAL〜GOAL を左右 LINE に合わせ、線は今の位置（shownGoal）に描く
  const W = 300;
  const LINE = 100;
  const x = W / 2 + (Math.max(-shownGoal, Math.min(shownGoal, shownPos)) / GOAL) * LINE;
  const gx = (shownGoal / GOAL) * LINE;
  const shake = live ? Math.sin(performance.now() / 40) * 1.2 : 0;
  return (
    <GameFrame
      className="tsunahiki"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : teams.flat()}
      scores={s.wins}
      unit="勝"
      hint={canPull ? "どんどん押して引っぱる！" : mySide < 0 && !over ? "この回は見る番です" : "合図を待っています"}
      countdown={{ count, note: "印を自分の側の線まで引いたら勝ち" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(s.match + 1, 3)} / 3 回目
      </p>
      <p className="ts-line" aria-live="polite">
        {line}
      </p>
      <div className="ts-teams">
        {shownTeams.map((t, k) => (
          <div key={k} className={"ts-team" + (k === 1 ? " is-right" : "") + (mySide === k && !revealing ? " is-mine" : "")}>
            {t.map((p) => (
              <span key={p} className={`ts-chip seat-c${p}`}>
                {playerLabels[p]}
              </span>
            ))}
          </div>
        ))}
      </div>
      <svg className="ts-rope" viewBox={`0 0 ${W} 90`} aria-label="綱">
        <rect width={W} height="90" fill="#eaf3e0" rx="10" />
        <line x1={W / 2 - gx} x2={W / 2 - gx} y1="10" y2="80" stroke="#26324f" strokeWidth="3" strokeDasharray="5 4" />
        <line x1={W / 2 + gx} x2={W / 2 + gx} y1="10" y2="80" stroke="#26324f" strokeWidth="3" strokeDasharray="5 4" />
        <line x1={W / 2} x2={W / 2} y1="20" y2="70" stroke="#b9c4a8" strokeWidth="2" />
        <g transform={`translate(${x - W / 2} ${shake})`}>
          <path d={`M-40 45 Q${W / 4} ${43 + shake} ${W / 2} 45 T${W + 40} 45`} fill="none" stroke="#c8a064" strokeWidth="9" strokeLinecap="round" />
          <path d={`M-40 45 Q${W / 4} ${43 + shake} ${W / 2} 45 T${W + 40} 45`} fill="none" stroke="#8a6638" strokeWidth="9" strokeDasharray="3 7" strokeLinecap="butt" />
          <path d={`M${W / 2} 45 L${W / 2 - 7} 22 H${W / 2 + 7} Z`} fill="#e0473d" stroke="#26324f" strokeWidth="2" strokeLinejoin="round" />
        </g>
        {shownTeams.map((t, k) => (
          <g key={k}>
            {t.map((p, i) => (
              <circle key={p} cx={k === 0 ? 14 + i * 16 : W - 14 - i * 16} cy="45" r="7" className={`seat-c${p}`} style={{ fill: "var(--seat)" }} stroke="#26324f" strokeWidth="2" />
            ))}
          </g>
        ))}
      </svg>
      <button
        type="button"
        className={"kit-btn is-primary is-big ts-btn" + (pushed % 2 ? " is-pushed" : "")}
        disabled={!canPull}
        onPointerDown={() => {
          if (!canPull) return;
          taps.current = Math.min(taps.current + 1, MAX_N * 2);
          setPushed((n) => n + 1);
        }}
      >
        引っぱる！
      </button>
    </GameFrame>
  );
}

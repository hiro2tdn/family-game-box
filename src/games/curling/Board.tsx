import { useEffect, useMemo, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import type { BoardProps } from "../../platform/types";
import { useClock } from "../../platform/ui/ChallengeBoard";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { endsOf, HOG, HOUSE, isOver, MAX_DX, RINGS, simulate, STONE_R, stonesEach, type CurlingAction, type CurlingState, type Stone } from "./rules";
import "./style.css";

/** 絵に出すシートの範囲（y がこれより上だけ。絵の y = TOP - y） */
const TOP = 300;
const VIEW_H = 180;
const RING_COLORS = ["#3f7fc8", "#fff", "#d4463c", "#fff"];
/** エンドの点を見せる時間（ミリ秒） */
const END_MS = 2200;

type Phase = "aim" | "power" | "sent";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<CurlingState, CurlingAction>) {
  const over = isOver(state);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : state.turn);
  const key = `${state.end}:${state.thrown}`;
  const perEnd = state.players * stonesEach(state.players);
  return (
    <GameFrame className="curling" {...frame} scores={state.scores} unit="点" hint="向きと強さを決める">
      <p className="kit-sub">
        {Math.min(state.end + 1, endsOf(state.players))} / {endsOf(state.players)} エンド・{Math.min(state.thrown + 1, perEnd)} / {perEnd} 投目
      </p>
      <Turn key={key} turnKey={key} state={state} myTurn={myTurn} over={over} onAction={onAction} labels={playerLabels} />
    </GameFrame>
  );
}

function Turn({
  turnKey,
  state,
  myTurn,
  over,
  onAction,
  labels,
}: {
  turnKey: string;
  state: CurlingState;
  myTurn: boolean;
  over: boolean;
  onAction: (a: CurlingAction) => void;
  labels: string[];
}) {
  const last = state.last;
  // 直前の1投の動き（この画面で見ていたときだけ。開き直した画面では止まった石だけ）
  const replay = useMemo(() => {
    if (!last) return null;
    const frames: Stone[][] = [];
    const final = simulate(last.before, last.seat, last.shot, (st) => frames.push(st));
    frames.push(final);
    return frames;
  }, [last]);
  const [fresh] = useState(() => !!last);
  const [anim, setAnim] = useState(fresh);
  const [showEnd, setShowEnd] = useState(fresh && !!last?.endScore);
  const t = useClock(true);
  const frameIdx = replay ? Math.min(replay.length - 1, Math.floor(t * 30 * 1.6)) : 0;
  useEffect(() => {
    if (anim && replay && frameIdx >= replay.length - 1) setAnim(false);
  }, [anim, replay, frameIdx]);
  useEffect(() => {
    if (anim || !showEnd) return;
    const id = window.setTimeout(() => setShowEnd(false), END_MS);
    return () => window.clearTimeout(id);
  }, [anim, showEnd]);
  const busy = anim || showEnd;

  // ねらう：やじるし（左右）→ ゲージ（強さ）
  const [phase, setPhase] = useState<Phase>("aim");
  const [dx, setDx] = useState(0);
  const phaseAt = useRef<number | null>(null);
  const can = myTurn && !over && !busy;
  if (can && phaseAt.current === null) phaseAt.current = t;
  const lt = phaseAt.current === null ? 0 : t - phaseAt.current;
  const swing = Math.sin(lt * 1.8) * MAX_DX;
  const gauge = tri(lt * 0.55);
  const tap = () => {
    if (!can) return;
    if (phase === "aim") {
      setDx(swing);
      setPhase("power");
      phaseAt.current = t;
    } else if (phase === "power") {
      setPhase("sent");
      onAction({ type: "throw", dx: r3(dx), power: r3(gauge) });
    }
  };
  const mine = can && phase !== "sent" ? { key: turnKey, phase, dx: r3(phase === "aim" ? swing : dx), power: phase === "power" ? r3(gauge) : 0 } : null;
  const ghosts = useGhosts<{ key: string; phase: Phase; dx: number; power: number }>(mine);
  const g = ghosts[state.turn];
  const aimView = mine ?? (!busy && g && g.key === turnKey && typeof g.dx === "number" ? g : null);

  const stones: Stone[] = anim && replay ? replay[frameIdx] : showEnd && replay ? replay[replay.length - 1] : state.stones;
  let msg: string;
  if (over && !busy) msg = "全部のエンドが終わりました";
  else if (anim && last) msg = `${labels[last.seat]}が投げた`;
  else if (showEnd && last?.endScore) msg = last.endScore.points > 0 ? `${labels[last.endScore.seat]}に ${last.endScore.points}点！` : "このエンドは0点";
  else if (myTurn) msg = phase === "aim" ? "タップで向きを決める" : "タップで強さを決める";
  else msg = `${labels[state.turn]}の番`;
  const ys = (y: number) => TOP - y;
  return (
    <>
      <svg className="cu-sheet" viewBox={`0 0 100 ${VIEW_H}`} onPointerDown={tap} role="button" aria-label="シート">
        <rect width="100" height={VIEW_H} fill="#eef6fb" />
        {RINGS.map((r, i) => (
          <circle key={r} cx={HOUSE.x} cy={ys(HOUSE.y)} r={r} fill={RING_COLORS[i]} stroke="#9fb7c9" strokeWidth="0.5" />
        ))}
        <line x1="0" x2="100" y1={ys(HOUSE.y)} y2={ys(HOUSE.y)} stroke="#9fb7c9" strokeWidth="0.4" />
        <line x1={HOUSE.x} x2={HOUSE.x} y1="0" y2={VIEW_H} stroke="#9fb7c9" strokeWidth="0.4" />
        <line x1="0" x2="100" y1={ys(HOG)} y2={ys(HOG)} stroke="#d4463c" strokeWidth="1" />
        {stones.map((s, i) => (
          <g key={i} transform={`translate(${s.x} ${ys(s.y)})`}>
            <circle r={STONE_R} fill="#b8bfca" stroke="#26324f" strokeWidth="0.8" />
            <circle r={STONE_R * 0.62} fill={`var(--seat${s.seat})`} stroke="#26324f" strokeWidth="0.6" />
          </g>
        ))}
        {aimView && (
          <g>
            <line x1="50" y1={VIEW_H} x2={50 + aimView.dx * 260} y2={VIEW_H - 32} stroke="#26324f" strokeWidth="1.6" strokeDasharray="3 2" />
            <path d={`M${50 + aimView.dx * 260} ${VIEW_H - 36} l-3 6 h6 z`} fill="#26324f" />
          </g>
        )}
      </svg>
      <p className="kit-msg cu-msg" aria-live="polite">
        {msg}
      </p>
      {/* 操作の欄は、ほかの人の番でも場所を取っておく（大きさを変えない） */}
      <div className="cu-ctl" style={can && phase !== "sent" ? undefined : { visibility: "hidden" }}>
        <div className="cu-gauge" aria-label="強さ">
          <span style={{ bottom: `${(phase === "power" ? gauge : 0) * 100}%` }} />
        </div>
        <button type="button" className="kit-btn is-primary is-big" disabled={!can || phase === "sent"} onPointerDown={tap}>
          {phase === "power" ? "強さを" : "向きを"}
          <br />
          決める
        </button>
      </div>
    </>
  );
}

/** 0→1→0 をくり返す */
const tri = (x: number) => {
  const f = x - Math.floor(x);
  return f < 0.5 ? f * 2 : 2 - f * 2;
};
const r3 = (v: number) => Math.round(v * 1000) / 1000;

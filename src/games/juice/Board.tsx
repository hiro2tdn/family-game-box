import { useId, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import { useTilt } from "../../platform/sensor";
import type { BoardProps } from "../../platform/types";
import { TimeBar, useFrame } from "../../platform/ui/ChallengeBoard";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { FruitArt } from "./art";
import { cupOf, cupsOf, isOver, JUICES, MIN, pourOf, RATE, stepFlow, TURN_TIME, type JuiceAction, type JuiceState } from "./rules";
import "./style.css";

/** コップ（絵の中）：真ん中・口の幅・底・高さ */
const CX = 174;
const CUP_W = 84;
const BOTTOM = 232;
const HEIGHT = 120;
const TABLE = 240;
const RIM = BOTTOM - HEIGHT;
/** ふちを超えた分（％）の、盛り上がりの高さ（絵の px） */
const DOME_PX = 3.2;
/** ピッチャーの注ぎ口（ここを軸に傾く） */
const SPOUT = { x: 116, y: 54 };
const PITCHER = "M66 62 L104 62 Q110 58 116 54 Q113 63 106 68 L105 122 Q104 130 96 130 L75 130 Q67 130 67 122 Z";
/** あふれてから、結果を送るまで（秒） */
const SPILL_SHOW = 1.2;

/** 番の人の今の様子（ほかの人の画面へ送る。key は番の区別） */
interface Ghost {
  key: string;
  level: number;
  flow: number;
  lean: number;
  spilled: boolean;
}

interface Sim {
  t: number;
  poured: number;
  flow: number;
  lean: number;
  /** 注ぐ／「おしまい」のあと流れが止まるまで／送った */
  phase: "pour" | "stop" | "sent";
  spilledAt: number | null;
}

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<JuiceState, JuiceAction>) {
  const over = isOver(state);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : state.turn);
  const key = `${state.cup}:${state.level}:${state.turn}`;
  return (
    <GameFrame className="juice" {...frame} scores={state.spills} unit="回" hint="右に傾けて注ぐ">
      <Turn key={key + (myTurn ? ":me" : "")} turnKey={key} state={state} myTurn={myTurn} over={over} onAction={onAction} labels={playerLabels} />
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
  state: JuiceState;
  myTurn: boolean;
  over: boolean;
  onAction: (a: JuiceAction) => void;
  labels: string[];
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const cupIdx = Math.min(state.cup, cupsOf(state) - 1);
  const cup = cupOf(state.seed, cupIdx);
  const juice = JUICES[cup.juice];
  const tilt = useTilt({ degPerPx: 0.3 });
  const sim = useRef<Sim>({ t: 0, poured: 0, flow: 0, lean: 0, phase: "pour", spilledAt: null });
  const [view, setView] = useState<Sim>(sim.current);

  const send = (s: Sim) => {
    s.phase = "sent";
    onAction({ type: "pour", amount: Math.max(MIN, s.poured) });
  };
  useFrame((dt) => {
    const s = sim.current;
    if (s.phase === "sent") return;
    s.t += dt;
    if (s.spilledAt !== null) {
      s.flow = 0;
      s.lean -= s.lean * Math.min(1, dt / 0.25);
      if (s.t - s.spilledAt >= SPILL_SHOW) send(s);
      setView({ ...s });
      return;
    }
    if (s.phase === "pour" && s.t >= TURN_TIME) s.phase = "stop";
    const gamma = s.phase === "pour" ? tilt.read().gamma : 0;
    s.flow = stepFlow(s.flow, pourOf(gamma), dt);
    s.poured += s.flow * RATE * dt;
    s.lean = s.phase === "pour" ? gamma : s.lean - s.lean * Math.min(1, dt / 0.25);
    if (state.level + s.poured > cup.limit) s.spilledAt = s.t;
    else if (s.phase === "stop" && s.flow === 0) send(s);
    setView({ ...s });
  }, myTurn && !over);

  const s = view;
  const mine: Ghost | null = myTurn ? { key: turnKey, level: r2(state.level + s.poured), flow: r2(s.flow), lean: Math.round(s.lean), spilled: s.spilledAt !== null } : null;
  const ghosts = useGhosts<Ghost>(mine);
  const g = !myTurn ? ghosts[state.turn] : undefined;
  const watch = g && g.key === turnKey && typeof g.level === "number" ? g : null;
  const level = mine ? mine.level : watch ? watch.level : state.level;
  const flow = mine ? mine.flow : watch ? watch.flow : 0;
  const leanDeg = mine ? mine.lean : watch ? watch.lean : 0;
  const spilled = mine ? mine.spilled : watch ? watch.spilled : false;

  const last = state.last;
  let msg: string;
  if (over) msg = "全部のコップが終わりました";
  else if (spilled) msg = "あふれた！";
  else if (last?.spilled) msg = `${labels[last.seat]}があふれさせた！ 次のコップへ`;
  else if (last) msg = `${labels[last.seat]}が ${last.amount.toFixed(1)}％ 注いだ`;
  else msg = "ふちを超えても、少しは耐えるよ";

  // 絵
  const half = CUP_W / 2;
  const x0 = CX - half;
  const x1 = CX + half;
  const yAt = (h: number) => BOTTOM - (Math.min(100, h) / 100) * HEIGHT;
  const t = s.t + (watch ? performance.now() / 1000 : 0);
  const near = !spilled && cup.limit - level < 1.2 && level > 100;
  const amp = 0.6 + flow * 2.2;
  const shake = near ? Math.sin(t * 40) * 1.5 : 0;
  const bulge = Math.max(0, level - 100) * DOME_PX;
  let liquid: string;
  if (level <= 100) {
    const y = yAt(level);
    const pts: string[] = [];
    for (let x = x0; x <= x1 + 0.1; x += 6) pts.push(`${x.toFixed(1)} ${(y + amp * Math.sin(x * 0.22 + t * 7)).toFixed(1)}`);
    liquid = `M${x0} ${BOTTOM} L${pts.join(" L")} L${x1} ${BOTTOM} Z`;
  } else {
    // ふちより上は、ぷくっとした山（ふちからはみ出さない。ふるえると少しゆれる）
    liquid = `M${x0} ${BOTTOM} L${x0} ${RIM} C${x0 + 8} ${RIM - bulge * 1.25 + shake} ${x1 - 8} ${RIM - bulge * 1.25 - shake} ${x1} ${RIM} L${x1} ${BOTTOM} Z`;
  }
  const topY = level <= 100 ? yAt(level) : RIM - bulge * 0.95;
  const landX = CX - half * 0.4;
  const sw = 2 + flow * 7;
  const wob = Math.sin(t * 22) * 1.2;
  const lean = Math.max(-6, Math.min(52, leanDeg * 1.5));
  const pitcherSurf = 90;
  const elapsed = myTurn ? s.t : 0;

  return (
    <>
      <p className="kit-sub">
        {cupIdx + 1} / {cupsOf(state)} 杯目
      </p>
      <div className="jc-stage" {...(myTurn ? tilt.drag : {})}>
        <svg viewBox="0 0 260 250" aria-label={`${cupIdx + 1}杯目のコップ`}>
          <defs>
            <pattern id={`${uid}tile`} width="26" height="26" patternUnits="userSpaceOnUse">
              <rect width="26" height="26" fill="#fdf6e8" />
              <path d="M26 0 V26 H0" fill="none" stroke="#efe2c8" strokeWidth="1.5" />
            </pattern>
            <clipPath id={`${uid}pit`}>
              <path d={PITCHER} />
            </clipPath>
          </defs>
          <rect width="260" height={TABLE} fill={`url(#${uid}tile)`} />
          <rect y={TABLE} width="260" height={250 - TABLE} fill="#c98d55" />
          <line x1="0" x2="260" y1={TABLE} y2={TABLE} stroke="#9c6534" strokeWidth="2.5" />

          {spilled && <ellipse cx={CX} cy={TABLE + 2} rx={half + 26} ry="5" fill={juice.color} opacity="0.9" />}
          {/* うしろのガラス・中身 */}
          <rect x={x0} y={RIM} width={CUP_W} height={HEIGHT} fill="#e6f4ff" opacity="0.55" />
          <path d={liquid} fill={juice.color} />
          <path d={liquid} fill="none" stroke={juice.light} strokeWidth="2" opacity="0.8" />
          {/* 前のガラス */}
          <rect x={x0 - 3} y={BOTTOM} width={CUP_W + 6} height={TABLE - BOTTOM} rx="2" fill="#d8ecfb" stroke="var(--ink)" strokeWidth="3" />
          <path d={`M${x0} ${RIM - 2} V${BOTTOM} M${x1} ${BOTTOM} V${RIM - 2}`} stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <path d={`M${x0 + 7} ${yAt(84)} V${yAt(18)}`} stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.7" />
          {spilled && (
            <path d={`M${x0 - 1} ${RIM - 2} L${x0 - 5} ${TABLE} M${x1 + 1} ${RIM - 2} L${x1 + 5} ${TABLE}`} stroke={juice.color} strokeWidth="5" strokeLinecap="round" fill="none" />
          )}

          {flow > 0 && (
            <>
              <path d={`M${SPOUT.x} ${SPOUT.y} Q ${SPOUT.x + 16 + flow * 18 + wob} ${SPOUT.y + 2} ${landX} ${topY}`} stroke={juice.color} strokeWidth={sw} fill="none" strokeLinecap="round" />
              <path d={`M${SPOUT.x + 1} ${SPOUT.y} Q ${SPOUT.x + 14 + flow * 18 + wob} ${SPOUT.y + 2} ${landX - sw * 0.2} ${topY}`} stroke={juice.light} strokeWidth={sw * 0.3} fill="none" strokeLinecap="round" opacity="0.8" />
            </>
          )}

          {/* ピッチャー（左上。注ぎ口を軸に傾く。中のジュースはいつも水平） */}
          <g transform={`rotate(${lean} ${SPOUT.x} ${SPOUT.y})`}>
            <path d="M66 74 C44 72 44 116 66 114" stroke="var(--ink)" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path d={PITCHER} fill="#eef7ff" />
            <g clipPath={`url(#${uid}pit)`}>
              <rect x="0" y={pitcherSurf} width="200" height="200" fill={juice.color} transform={`rotate(${-lean} 86 ${pitcherSurf})`} />
              <rect x="0" y={pitcherSurf} width="200" height="3" fill={juice.light} transform={`rotate(${-lean} 86 ${pitcherSurf})`} />
            </g>
            <path d="M73 70 L73 120" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
            <path d={PITCHER} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="90" cy="100" r="12" fill="#fff" stroke="var(--ink)" strokeWidth="2" />
            <FruitArt kind={cup.juice} x={90} y={100} />
          </g>
        </svg>
      </div>
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      {/* 操作の欄は、ほかの人の番でも場所を取っておく（大きさを変えない） */}
      <div className="jc-controls" style={myTurn && !over ? undefined : { visibility: "hidden" }}>
        <TimeBar left={TURN_TIME - elapsed} total={TURN_TIME} />
        <button
          type="button"
          className="kit-btn is-primary is-big jc-end"
          disabled={!myTurn || s.phase !== "pour" || s.poured < MIN || s.spilledAt !== null}
          onPointerDown={() => {
            if (sim.current.phase === "pour" && sim.current.poured >= MIN) sim.current.phase = "stop";
          }}
        >
          おしまい
        </button>
      </div>
    </>
  );
}

const r2 = (v: number) => Math.round(v * 100) / 100;

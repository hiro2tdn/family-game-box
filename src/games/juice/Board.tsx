import { useId, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import { useTilt } from "../../platform/sensor";
import type { BoardProps } from "../../platform/types";
import { TimeBar, useFrame } from "../../platform/ui/ChallengeBoard";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { FruitArt } from "./art";
import { cupOf, FULL_ML, isOver, JUICES, mlText, pourOf, RATE, spilledOf, stepFlow, TIME, type JuiceAction, type JuiceState } from "./rules";
import "./style.css";

/** コップ（絵の中）：真ん中・口の幅・底・高さ */
const CX = 172;
const CUP_W = 64;
const BOTTOM = 232;
const HEIGHT = 92;
const TABLE = 240;
const RIM = BOTTOM - HEIGHT;
/** ふちを超えた分（％）の、盛り上がりの高さ（絵の px） */
const DOME_PX = 2.4;
/** ピッチャー（コップより大きく、注ぎ口がコップの真上） */
const PIT_SCALE = 1.7;
/** 注ぎ口（絵の中。ここを軸に傾く）と、ピッチャーの形の中での注ぎ口 */
const SPOUT = { x: 152, y: 58 };
const SPOUT_LOCAL = { x: 116, y: 54 };
const PIT_T = `translate(${SPOUT.x - SPOUT_LOCAL.x * PIT_SCALE} ${SPOUT.y - SPOUT_LOCAL.y * PIT_SCALE}) scale(${PIT_SCALE})`;
const PITCHER = "M66 62 L104 62 Q110 58 116 54 Q113 63 106 68 L105 122 Q104 130 96 130 L75 130 Q67 130 67 122 Z";
/** あふれてから、結果を送るまで（秒） */
const SPILL_SHOW = 1.2;

/** 自分のコップの今の様子（ほかの人の画面へ送る。％） */
interface Ghost {
  level: number;
  flow: number;
  spilled: boolean;
}

interface Sim {
  t: number;
  /** 入った量（mL） */
  poured: number;
  flow: number;
  lean: number;
  /** 注ぐ／「おしまい」のあと流れが止まるまで／送った */
  phase: "pour" | "stop" | "sent";
  spilledAt: number | null;
}

const pct = (ml: number) => (ml / FULL_ML) * 100;

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<JuiceState, JuiceAction>) {
  const over = isOver(state);
  const cup = cupOf(state.seed);
  const juice = JUICES[cup.juice];
  const limitPct = pct(cup.limit);
  const me = disabled ? null : myPlayer;
  const done = me !== null && state.amounts[me] !== null;
  const fresh = state.amounts.every((a) => a === null);
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && me !== null, () => setGo(true));
  const playing = me !== null && !over && !done && (go || !fresh);

  const tilt = useTilt({ degPerPx: 0.3 });
  const sim = useRef<Sim>({ t: 0, poured: 0, flow: 0, lean: 0, phase: "pour", spilledAt: null });
  const [view, setView] = useState<Sim>(sim.current);
  const send = (s: Sim) => {
    s.phase = "sent";
    onAction({ type: "done", amount: Math.round(s.poured * 10) / 10 });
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
    if (s.phase === "pour" && s.t >= TIME) s.phase = "stop";
    const gamma = s.phase === "pour" ? tilt.read().gamma : 0;
    s.flow = stepFlow(s.flow, pourOf(gamma), dt);
    s.poured += s.flow * RATE * dt;
    s.lean = s.phase === "pour" ? gamma : s.lean - s.lean * Math.min(1, dt / 0.25);
    if (s.poured > cup.limit) s.spilledAt = s.t;
    else if (s.phase === "stop" && s.flow === 0) send(s);
    setView({ ...s });
  }, playing);

  const s = view;
  const mine: Ghost | null = playing ? { level: r2(pct(s.poured)), flow: r2(s.flow), spilled: s.spilledAt !== null } : null;
  const ghosts = useGhosts<Ghost>(mine);
  /** 席ごとに見せるコップ（％）：終わった人は記録の量、注いでいる人は送られてきた様子 */
  const cupView = (p: number) => {
    const a = state.amounts[p];
    if (a !== null) return { level: pct(a), flow: 0, spilled: spilledOf(state, a) };
    if (p === me) return { level: pct(s.poured), flow: s.flow, spilled: s.spilledAt !== null };
    const g = ghosts[p];
    return g && typeof g.level === "number" ? g : { level: 0, flow: 0, spilled: false };
  };
  const big = me !== null ? cupView(me) : { level: 0, flow: 0, spilled: false };
  const leanDeg = playing || (me !== null && sim.current.phase !== "pour") ? s.lean : 0;

  let msg: string;
  if (over) msg = "みんな注ぎ終わりました";
  else if (big.spilled) msg = "あふれた！";
  else if (done) msg = `${mlText(state.amounts[me!]!)} 入れた！ みんなを待っています`;
  else msg = "ふちを超えても、少しは耐えるよ";

  const others = Array.from({ length: state.players }, (_, p) => p).filter((p) => p !== me);
  const t = performance.now() / 1000;
  return (
    <GameFrame
      className="juice"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={state.amounts.flatMap((a, p) => (a === null ? [p] : []))}
      notes={state.amounts.map((a) => (a === null ? undefined : over ? (spilledOf(state, a) ? "あふれた" : mlText(a)) : "おしまい"))}
      hint={playing ? "右に傾けて注ぐ" : "ほかの人を待っています"}
      countdown={{ count, note: "あふれる寸前まで注いだ人の勝ち" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="jc-others">
        {others.map((p) => {
          const v = cupView(p);
          const a = state.amounts[p];
          return (
            <div key={p} className={`jc-other seat-c${p}`}>
              <svg viewBox="0 0 60 64" aria-label={`${playerLabels[p]}のコップ`}>
                <MiniCup level={v.level} flow={v.flow} spilled={v.spilled} limitPct={limitPct} color={juice.color} t={t} />
              </svg>
              <span className="jc-other-name">{playerLabels[p]}</span>
              <span className="jc-other-note">{a === null ? " " : over ? (v.spilled ? "あふれた" : mlText(a)) : "おしまい"}</span>
            </div>
          );
        })}
      </div>
      <div className="jc-stage" {...(playing ? tilt.drag : {})}>
        <BigCup level={big.level} flow={big.flow} spilled={big.spilled} lean={leanDeg} limitPct={limitPct} juiceIdx={cup.juice} t={playing ? s.t : t} />
      </div>
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      {/* 操作の欄は、終わったあとも場所を取っておく（大きさを変えない） */}
      <div className="jc-controls" style={playing ? undefined : { visibility: "hidden" }}>
        <TimeBar left={TIME - (playing ? s.t : 0)} total={TIME} />
        <button
          type="button"
          className="kit-btn is-primary is-big jc-end"
          disabled={!playing || s.phase !== "pour" || s.spilledAt !== null}
          onPointerDown={() => {
            if (sim.current.phase === "pour") sim.current.phase = "stop";
          }}
        >
          おしまい
        </button>
      </div>
    </GameFrame>
  );
}

/** ほかの人のコップ（小さく） */
function MiniCup({ level, flow, spilled, limitPct, color, t }: { level: number; flow: number; spilled: boolean; limitPct: number; color: string; t: number }) {
  const x0 = 14;
  const x1 = 46;
  const bottom = 58;
  const h = 44;
  const rim = bottom - h;
  const near = !spilled && level > 100 && limitPct - level < 1.2;
  const shake = near ? Math.sin(t * 40) * 1 : 0;
  const bulge = Math.max(0, level - 100) * 1.2;
  const y = bottom - (Math.min(100, level) / 100) * h;
  const liquid = level <= 100 ? `M${x0} ${bottom} L${x0} ${y} L${x1} ${y} L${x1} ${bottom} Z` : `M${x0} ${bottom} L${x0} ${rim} C${x0 + 4} ${rim - bulge * 1.25 + shake} ${x1 - 4} ${rim - bulge * 1.25 - shake} ${x1} ${rim} L${x1} ${bottom} Z`;
  return (
    <>
      <rect x={x0} y={rim} width={x1 - x0} height={h} fill="#e6f4ff" opacity="0.6" />
      {level > 0 && <path d={liquid} fill={color} />}
      {flow > 0 && <path d={`M${x0 + 6} 0 L${x0 + 6} ${Math.min(y, rim)}`} stroke={color} strokeWidth={1 + flow * 3} strokeLinecap="round" />}
      {spilled && <ellipse cx="30" cy="60" rx="26" ry="3" fill={color} />}
      <path d={`M${x0} ${rim - 1} V${bottom} H${x1} V${rim - 1}`} stroke="#26324f" strokeWidth="2" fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <line x1="2" x2="58" y1={bottom + 1} y2={bottom + 1} stroke="var(--seat)" strokeWidth="2.5" />
    </>
  );
}

/** 自分のコップとピッチャー */
function BigCup({ level, flow, spilled, lean: leanDeg, limitPct, juiceIdx, t }: { level: number; flow: number; spilled: boolean; lean: number; limitPct: number; juiceIdx: number; t: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const juice = JUICES[juiceIdx];
  const half = CUP_W / 2;
  const x0 = CX - half;
  const x1 = CX + half;
  const yAt = (h: number) => BOTTOM - (Math.min(100, h) / 100) * HEIGHT;
  const near = !spilled && limitPct - level < 1.2 && level > 100;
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
  const landX = SPOUT.x + 2;
  const sw = 2 + flow * 7;
  const wob = Math.sin(t * 22) * 1.2;
  const lean = Math.max(-6, Math.min(52, leanDeg * 1.5));
  const pitcherSurf = 90;
  return (
    <svg viewBox="0 0 260 250" aria-label="自分のコップ">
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
      <rect x={x0} y={RIM} width={CUP_W} height={HEIGHT} fill="#e6f4ff" opacity="0.55" />
      {level > 0 && <path d={liquid} fill={juice.color} />}
      {level > 0 && <path d={liquid} fill="none" stroke={juice.light} strokeWidth="2" opacity="0.8" />}
      <rect x={x0 - 3} y={BOTTOM} width={CUP_W + 6} height={TABLE - BOTTOM} rx="2" fill="#d8ecfb" stroke="var(--ink)" strokeWidth="3" />
      <path d={`M${x0} ${RIM - 2} V${BOTTOM} M${x1} ${BOTTOM} V${RIM - 2}`} stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d={`M${x0 + 7} ${yAt(84)} V${yAt(18)}`} stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.7" />
      {spilled && <path d={`M${x0 - 1} ${RIM - 2} L${x0 - 5} ${TABLE} M${x1 + 1} ${RIM - 2} L${x1 + 5} ${TABLE}`} stroke={juice.color} strokeWidth="5" strokeLinecap="round" fill="none" />}

      {flow > 0 && (
        <>
          <path d={`M${SPOUT.x} ${SPOUT.y} Q ${SPOUT.x + 4 + flow * 6 + wob} ${SPOUT.y + 8} ${landX} ${topY}`} stroke={juice.color} strokeWidth={sw} fill="none" strokeLinecap="round" />
          <path d={`M${SPOUT.x + 1} ${SPOUT.y} Q ${SPOUT.x + 3 + flow * 6 + wob} ${SPOUT.y + 8} ${landX - sw * 0.2} ${topY}`} stroke={juice.light} strokeWidth={sw * 0.3} fill="none" strokeLinecap="round" opacity="0.8" />
        </>
      )}

      {/* ピッチャー（左上。コップより大きい。注ぎ口を軸に傾く。中のジュースはいつも水平） */}
      <g transform={`rotate(${lean} ${SPOUT.x} ${SPOUT.y}) ${PIT_T}`}>
        <path d="M66 74 C44 72 44 116 66 114" stroke="var(--ink)" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d={PITCHER} fill="#eef7ff" />
        <g clipPath={`url(#${uid}pit)`}>
          <rect x="0" y={pitcherSurf} width="200" height="200" fill={juice.color} transform={`rotate(${-lean} 86 ${pitcherSurf})`} />
          <rect x="0" y={pitcherSurf} width="200" height="3" fill={juice.light} transform={`rotate(${-lean} 86 ${pitcherSurf})`} />
        </g>
        <path d="M73 70 L73 120" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
        <path d={PITCHER} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="90" cy="100" r="12" fill="#fff" stroke="var(--ink)" strokeWidth="2" />
        <FruitArt kind={juiceIdx} x={90} y={100} />
      </g>
    </svg>
  );
}

const r2 = (v: number) => Math.round(v * 100) / 100;

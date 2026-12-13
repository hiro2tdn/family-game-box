import { Fragment, useEffect, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import type { BoardProps } from "../../platform/types";
import { TimeBar, useFrame } from "../../platform/ui/ChallengeBoard";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { DrinkArt, useSeatColorIndex } from "./art";
import { cupOf, FULL_ML, isOver, mlText, RATE, spilledOf, stepFlow, TIME, type JuiceAction, type JuiceState } from "./rules";
import "./style.css";

/** 1人分の絵（幅 FRAME_W × 高さ FRAME_H）の中の、コップ：真ん中・口の幅・底・高さ */
const FRAME_W = 100;
const FRAME_H = 170;
const CX = 50;
const CUP_W = 58;
const BOTTOM = 152;
const HEIGHT = 96;
const TABLE = 160;
const RIM = BOTTOM - HEIGHT;
/** ふちを超えた分（％）の、盛り上がりの高さ（絵の px） */
const DOME_PX = 2.4;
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
  /** 注ぐ／「おしまい」のあと流れが止まるまで／送った */
  phase: "pour" | "stop" | "sent";
  spilledAt: number | null;
}

const pct = (ml: number) => (ml / FULL_ML) * 100;

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<JuiceState, JuiceAction>) {
  const over = isOver(state);
  const cup = cupOf(state.seed);
  const limitPct = pct(cup.limit);
  const me = disabled ? null : myPlayer;
  const done = me !== null && state.amounts[me] !== null;
  const fresh = state.amounts.every((a) => a === null);
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && me !== null, () => setGo(true));
  const playing = me !== null && !over && !done && (go || !fresh);

  // 自分のコップを押しているか（指が外へ出ても、はなすまで押していることにする）
  const pressed = useRef(false);
  useEffect(() => {
    const up = () => (pressed.current = false);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);
  const sim = useRef<Sim>({ t: 0, poured: 0, flow: 0, phase: "pour", spilledAt: null });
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
      if (s.t - s.spilledAt >= SPILL_SHOW) send(s);
      setView({ ...s });
      return;
    }
    if (s.phase === "pour" && s.t >= TIME) s.phase = "stop";
    s.flow = stepFlow(s.flow, s.phase === "pour" && pressed.current, dt);
    s.poured += s.flow * RATE * dt;
    if (s.poured > cup.limit) s.spilledAt = s.t;
    else if (s.phase === "stop" && s.flow === 0) send(s);
    setView({ ...s });
  }, playing);

  const s = view;
  const mine: Ghost | null = playing ? { level: r2(pct(s.poured)), flow: r2(s.flow), spilled: s.spilledAt !== null } : null;
  const ghosts = useGhosts<Ghost>(mine);
  /** 席ごとに見せるコップ（％）：自分は手元の様子、終わった人は記録の量、注いでいる人は送られてきた様子 */
  const cupView = (p: number): Ghost => {
    const a = state.amounts[p];
    if (p === me && (playing || sim.current.phase === "sent")) return { level: a !== null ? pct(a) : pct(s.poured), flow: s.flow, spilled: a !== null ? spilledOf(state, a) : s.spilledAt !== null };
    if (a !== null) return { level: pct(a), flow: 0, spilled: spilledOf(state, a) };
    const g = ghosts[p];
    return g && typeof g.level === "number" ? g : { level: 0, flow: 0, spilled: false };
  };
  const myCup = me !== null ? cupView(me) : null;

  let msg: string;
  if (over) msg = "みんな注ぎ終わりました";
  else if (myCup?.spilled) msg = "あふれた！";
  else if (done) msg = `${mlText(state.amounts[me!]!)} 入れた！ みんなを待っています`;
  else if (playing) msg = "自分のコップを押すと注げるよ";
  else msg = "ふちを超えても、少しは耐えるよ";

  const t = performance.now() / 1000;
  const stage = useRef<HTMLDivElement>(null);
  const drinks = useSeatColorIndex(stage, state.players);
  // 4人は2段（2人ずつ）、ほかは1段に並べる
  const cols = state.players === 4 ? 2 : state.players;
  const seats = Array.from({ length: state.players }, (_, p) => p);
  const rows = seats.length > cols ? [seats.slice(0, cols), seats.slice(cols)] : [seats];
  const stageH = rows.length > 1 ? 54 : 44;
  return (
    <GameFrame
      className="juice"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={state.amounts.flatMap((a, p) => (a === null ? [p] : []))}
      notes={state.amounts.map((a) => (a === null ? undefined : over ? (spilledOf(state, a) ? "あふれた" : mlText(a)) : "おしまい"))}
      hint={playing ? "自分のコップを押して注ぐ" : "ほかの人を待っています"}
      countdown={{ count, note: "あふれる寸前まで注いだ人の勝ち" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="jc-stage" ref={stage} style={{ width: `min(94cqw, ${(stageH * FRAME_W * cols) / (FRAME_H * rows.length)}cqh)`, gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {rows.map((row, r) => (
          <Fragment key={r}>
            <svg viewBox={`0 0 ${FRAME_W * cols} ${FRAME_H}`} aria-label={r === 0 ? "みんなのコップ" : undefined}>
              {row.map((p, k) => (
                <g
                  key={p}
                  className={`seat-c${p}` + (p === me ? " jc-mine" : "")}
                  transform={`translate(${k * FRAME_W} 0)`}
                  onPointerDown={
                    p === me
                      ? (e) => {
                          e.preventDefault();
                          pressed.current = true;
                        }
                      : undefined
                  }
                >
                  <CupFrame {...cupView(p)} limitPct={limitPct} t={t + p} mine={p === me} active={p === me && playing} drink={drinks[p]} />
                </g>
              ))}
            </svg>
            {row.map((p) => {
              const a = state.amounts[p];
              return (
                <div key={p} className={`jc-name seat-c${p}` + (p === me ? " is-me" : "")}>
                  <span className="jc-name-label">{playerLabels[p]}</span>
                  <span className="jc-name-note">{a === null ? " " : over ? (spilledOf(state, a) ? "あふれた" : mlText(a)) : "おしまい"}</span>
                </div>
              );
            })}
          </Fragment>
        ))}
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

/** 1人分のコップ（幅 FRAME_W の絵）。上から注がれる。自分のところは壁がタイルで、押せることを示す */
function CupFrame({ level, flow, spilled, limitPct, t, mine, active, drink }: Ghost & { limitPct: number; t: number; mine: boolean; active: boolean; drink: number }) {
  const half = CUP_W / 2;
  const x0 = CX - half;
  const x1 = CX + half;
  const yAt = (h: number) => BOTTOM - (Math.min(100, h) / 100) * HEIGHT;
  const near = !spilled && limitPct - level < 1.2 && level > 100;
  const amp = 0.5 + flow * 1.8;
  const shake = near ? Math.sin(t * 40) * 1.2 : 0;
  const bulge = Math.max(0, level - 100) * DOME_PX;
  let liquid: string;
  if (level <= 100) {
    const y = yAt(level);
    const pts: string[] = [];
    for (let x = x0; x <= x1 + 0.1; x += 5) pts.push(`${x.toFixed(1)} ${(y + amp * Math.sin(x * 0.25 + t * 7)).toFixed(1)}`);
    liquid = `M${x0} ${BOTTOM} L${pts.join(" L")} L${x1} ${BOTTOM} Z`;
  } else {
    // ふちより上は、ぷくっとした山（ふちからはみ出さない。ふるえると少しゆれる）
    liquid = `M${x0} ${BOTTOM} L${x0} ${RIM} C${x0 + 7} ${RIM - bulge * 1.25 + shake} ${x1 - 7} ${RIM - bulge * 1.25 - shake} ${x1} ${RIM} L${x1} ${BOTTOM} Z`;
  }
  const topY = level <= 100 ? yAt(level) : RIM - bulge * 0.95;
  const sw = 1.5 + flow * 6;
  const wob = Math.sin(t * 22) * 0.8;
  return (
    <>
      <rect width={FRAME_W} height={TABLE} fill={mine ? "#fdf6e8" : "#f6f1e6"} />
      {mine &&
        Array.from({ length: 4 }, (_, k) => <line key={k} x1="0" x2={FRAME_W} y1={(k + 1) * 32} y2={(k + 1) * 32} stroke="#efe2c8" strokeWidth="1.2" />)}
      <rect y={TABLE} width={FRAME_W} height={FRAME_H - TABLE} fill="#c98d55" />
      <line x1="0" x2={FRAME_W} y1={TABLE} y2={TABLE} stroke="#9c6534" strokeWidth="2.5" />
      {/* 仕切り（となりの人とのあいだ） */}
      <line x1={FRAME_W} x2={FRAME_W} y1="0" y2={TABLE} stroke="#e4d8c0" strokeWidth="2" />

      {spilled && <ellipse cx={CX} cy={TABLE + 2} rx={half + 20} ry="4.5" style={JUICE} opacity="0.9" />}
      <rect x={x0} y={RIM} width={CUP_W} height={HEIGHT} fill="#e6f4ff" opacity="0.55" />
      {level > 0 && <path d={liquid} style={JUICE} />}
      {level > 0 && <path d={liquid} fill="none" style={JUICE_LIGHT} strokeWidth="2" opacity="0.8" />}
      <rect x={x0 - 3} y={BOTTOM} width={CUP_W + 6} height={TABLE - BOTTOM} rx="2" fill="#d8ecfb" stroke="var(--ink)" strokeWidth="2.5" />
      <path d={`M${x0} ${RIM - 2} V${BOTTOM} M${x1} ${BOTTOM} V${RIM - 2}`} stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d={`M${x0 + 6} ${yAt(84)} V${yAt(30)}`} stroke="#fff" strokeWidth="3.5" strokeLinecap="round" opacity="0.7" />
      {spilled && <path d={`M${x0 - 1} ${RIM - 2} L${x0 - 5} ${TABLE} M${x1 + 1} ${RIM - 2} L${x1 + 5} ${TABLE}`} style={JUICE_LINE} strokeWidth="4" strokeLinecap="round" fill="none" />}
      {/* 飲み物のしるし（コップに付いた丸いシール） */}
      <circle cx={CX} cy={BOTTOM - 18} r="10.5" fill="#fff" stroke="var(--ink)" strokeWidth="1.8" />
      <DrinkArt kind={drink} x={CX} y={BOTTOM - 18} />

      {/* 上から注がれるジュース */}
      {flow > 0 && (
        <>
          <path d={`M${CX + wob} 0 L${CX} ${topY}`} style={JUICE_LINE} strokeWidth={sw} strokeLinecap="round" fill="none" />
          <path d={`M${CX - sw * 0.2 + wob} 0 L${CX - sw * 0.2} ${topY}`} style={JUICE_LIGHT} strokeWidth={sw * 0.3} strokeLinecap="round" fill="none" opacity="0.8" />
        </>
      )}
      {/* 押せるところ（自分のコップ全体）。押せるあいだは点線でかこむ */}
      {mine && <rect x="2" y="2" width={FRAME_W - 4} height={TABLE - 4} rx="8" fill="transparent" stroke={active ? "var(--seat)" : "none"} strokeWidth="2.5" strokeDasharray="6 4" />}
    </>
  );
}

/** ジュースの色は、その人の色（--seat） */
const JUICE = { fill: "var(--seat)" };
const JUICE_LINE = { stroke: "var(--seat)" };
const JUICE_LIGHT = { stroke: "color-mix(in srgb, var(--seat) 45%, #fff)" };

const r2 = (v: number) => Math.round(v * 100) / 100;

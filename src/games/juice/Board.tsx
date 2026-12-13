import { useId, useRef, useState } from "react";
import { DrinkArt, useSeatColorIndex } from "./art";
import { heightOf, SHAPES } from "./shapes";
import { useGhosts } from "../../platform/live";
import { useTilt } from "../../platform/sensor";
import type { BoardProps } from "../../platform/types";
import { TimeBar, useFrame } from "../../platform/ui/ChallengeBoard";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { cupOf, FULL_ML, isOver, mlText, pourOf, RATE, spilledOf, stepFlow, TIME, type JuiceAction, type JuiceState } from "./rules";
import "./style.css";

/** 1人分の絵（幅 FRAME_W × 高さ FRAME_H）。傾けたピッチャー（40°まで）も、取っ手つきのコップも、この中に収まる。コップの真ん中 */
const FRAME_W = 194;
const FRAME_H = 250;
const CX = 154;
const BOTTOM = 222;
const TABLE = 230;
/** 絵の見せる上の端（ピッチャーはコップのすぐ上なので、その上は見せない） */
const VIEW_TOP = 52;
/** ふちを超えた分（％）の、盛り上がりの高さ（絵の px） */
const DOME_PX = 1.4;
/** ピッチャー（コップより大きく、注ぎ口がコップの真上） */
const PIT_SCALE = 1.2;
/** 注ぎ口（絵の中。ここを軸に傾く）と、ピッチャーの形の中での注ぎ口 */
const SPOUT = { x: 120, y: 100 };
const SPOUT_LOCAL = { x: 116, y: 54 };
const PIT_T = `translate(${SPOUT.x - SPOUT_LOCAL.x * PIT_SCALE} ${SPOUT.y - SPOUT_LOCAL.y * PIT_SCALE}) scale(${PIT_SCALE})`;
const PITCHER = "M66 62 L104 62 Q110 58 116 54 Q113 63 106 68 L105 122 Q104 130 96 130 L75 130 Q67 130 67 122 Z";
/** あふれてから、結果を送るまで（秒） */
const SPILL_SHOW = 1.2;

/** 自分のコップの今の様子（ほかの人の画面へ送る。％） */
interface Ghost {
  level: number;
  flow: number;
  lean: number;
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
    // ピッチャーが右のコップでは、左の端を下げると注げる（向きをそろえて考える）
    const gamma = s.phase === "pour" ? tilt.read().gamma * cup.dir : 0;
    s.flow = stepFlow(s.flow, pourOf(gamma), dt);
    s.poured += s.flow * RATE * dt;
    s.lean = s.phase === "pour" ? gamma : s.lean - s.lean * Math.min(1, dt / 0.25);
    if (s.poured > cup.limit) s.spilledAt = s.t;
    else if (s.phase === "stop" && s.flow === 0) send(s);
    setView({ ...s });
  }, playing);

  const s = view;
  const mine: Ghost | null = playing ? { level: r2(pct(s.poured)), flow: r2(s.flow), lean: Math.round(s.lean), spilled: s.spilledAt !== null } : null;
  const ghosts = useGhosts<Ghost>(mine);
  /** 席ごとに見せるコップ（％）：終わった人は記録の量、注いでいる人は送られてきた様子 */
  const cupView = (p: number): Ghost => {
    const a = state.amounts[p];
    if (p === me && (playing || sim.current.phase === "sent")) return { level: a !== null ? pct(a) : pct(s.poured), flow: s.flow, lean: s.lean, spilled: a !== null ? spilledOf(state, a) : s.spilledAt !== null };
    if (a !== null) return { level: pct(a), flow: 0, lean: 0, spilled: spilledOf(state, a) };
    const g = ghosts[p];
    return g && typeof g.level === "number" ? { ...g, lean: g.lean ?? 0 } : { level: 0, flow: 0, lean: 0, spilled: false };
  };
  const big = me !== null ? cupView(me) : { level: 0, flow: 0, lean: 0, spilled: false };

  let msg: string;
  if (over) msg = "みんな注ぎ終わりました";
  else if (big.spilled) msg = "あふれた！";
  else if (done) msg = `${mlText(state.amounts[me!]!)} 入れた！ みんなを待っています`;
  else msg = "ふちを超えても、少しは耐えるよ";

  const t = performance.now() / 1000;
  const others = Array.from({ length: state.players }, (_, p) => p).filter((p) => p !== me);
  const stage = useRef<HTMLDivElement>(null);
  const drinks = useSeatColorIndex(stage, state.players);
  return (
    <GameFrame
      className="juice"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={state.amounts.flatMap((a, p) => (a === null ? [p] : []))}
      notes={state.amounts.map((a) => (a === null ? undefined : over ? (spilledOf(state, a) ? "あふれた" : mlText(a)) : "おしまい"))}
      hint={playing ? (cup.dir > 0 ? "右に傾けて注ぐ" : "左に傾けて注ぐ") : "ほかの人を待っています"}
      countdown={{ count, note: "あふれる寸前まで注いだ人の勝ち" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      {/* ほかの人のコップ（小さく。注いでいる様子がそのまま見える） */}
      <div className="jc-others" ref={stage}>
        {others.map((p) => {
          const a = state.amounts[p];
          return (
            <div key={p} className={`jc-other seat-c${p}`}>
              <svg viewBox={`0 ${VIEW_TOP} ${FRAME_W} ${FRAME_H - VIEW_TOP}`} aria-label={`${playerLabels[p]}のコップ`}>
                <CupFrame {...cupView(p)} limitPct={limitPct} t={t + p} mine={false} drink={drinks[p]} shape={cup.shape} dir={cup.dir} />
              </svg>
              <span className="jc-name-label">{playerLabels[p]}</span>
              <span className="jc-name-note">{a === null ? "\u00a0" : over ? (spilledOf(state, a) ? "あふれた" : mlText(a)) : "おしまい"}</span>
            </div>
          );
        })}
      </div>
      {/* 自分のコップ（大きく。ここを右に引っぱっても傾けたことになる） */}
      <div className={"jc-stage" + (me !== null ? ` seat-c${me}` : "")} {...(playing ? tilt.drag : {})} style={me === null ? { visibility: "hidden" } : undefined}>
        <svg viewBox={`0 ${VIEW_TOP} ${FRAME_W} ${FRAME_H - VIEW_TOP}`} aria-label="自分のコップ">
          {me !== null && <CupFrame {...cupView(me)} limitPct={limitPct} t={t} mine drink={drinks[me]} shape={cup.shape} dir={cup.dir} />}
        </svg>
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

/** 1人分のコップとピッチャー（幅 FRAME_W の絵。自分のところはテーブルの色を少し変える） */
function CupFrame({ level, flow, spilled, lean: leanDeg, limitPct, t, mine, drink, shape, dir }: Ghost & { limitPct: number; t: number; mine: boolean; drink: number; shape: number; dir: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const sh = SHAPES[shape] ?? SHAPES[0];
  // 形：底（足の上）から、ふちまで。高さ h（0〜1）での左右の x
  const base = BOTTOM - sh.stem;
  const rimY = base - sh.height;
  const yOf = (h: number) => base - h * sh.height;
  const xL = (h: number) => CX - (sh.width / 2) * sh.prof(h);
  const xR = (h: number) => CX + (sh.width / 2) * sh.prof(h);
  const wall = (side: (h: number) => number, from: number, to: number) => {
    const pts: string[] = [];
    const n = 16;
    for (let k = 0; k <= n; k++) {
      const h = from + ((to - from) * k) / n;
      pts.push(`${side(h).toFixed(1)} ${yOf(h).toFixed(1)}`);
    }
    return pts;
  };
  const glass = `M${wall(xL, 0, 1).join(" L")} L${wall(xR, 1, 0).join(" L")} Z`;
  const x0 = xL(1);
  const x1 = xR(1);
  const half = sh.width / 2;
  const near = !spilled && limitPct - level < 1.2 && level > 100;
  const amp = 0.6 + flow * 2.2;
  const shake = near ? Math.sin(t * 40) * 1.5 : 0;
  const bulge = Math.max(0, level - 100) * DOME_PX;
  const hf = heightOf(sh === SHAPES[shape] ? shape : 0, level);
  let liquid: string;
  if (level <= 100) {
    const y = yOf(hf);
    const a = xL(hf);
    const b = xR(hf);
    const surf: string[] = [];
    for (let x = a; x <= b + 0.1; x += 5) surf.push(`${x.toFixed(1)} ${(y + amp * Math.sin(x * 0.22 + t * 7)).toFixed(1)}`);
    liquid = `M${wall(xL, 0, hf).join(" L")} L${surf.join(" L")} L${wall(xR, hf, 0).join(" L")} Z`;
  } else {
    // ふちより上は、表面張力でぷくっと盛り上がる：上は平ら、ふちのところは丸く、ふちから少しだけはみ出す。ふるえると左右がゆれる
    const b = bulge;
    const r = Math.min(9, half * 0.4);
    liquid =
      `M${wall(xL, 0, 1).join(" L")} C${x0 - 2.5} ${rimY - b * 0.55} ${x0 + 1} ${rimY - b + shake} ${x0 + r} ${rimY - b + shake}` +
      ` L${x1 - r} ${rimY - b - shake} C${x1 - 1} ${rimY - b - shake} ${x1 + 2.5} ${rimY - b * 0.55} ${x1} ${rimY} L${wall(xR, 1, 0).join(" L")} Z`;
  }
  const topY = level <= 100 ? yOf(hf) : rimY - bulge;
  // 注ぎ口はコップの左（重ならない）。ジュースは弧をえがいてコップの中へ
  const landX = x0 + Math.min(12, half * 0.5);
  const sw = 2 + flow * 7;
  const wob = Math.sin(t * 22) * 1.2;
  // 絵の傾きは 40° まで（となりのコップにかからないように）
  const lean = Math.max(-6, Math.min(40, leanDeg * 1.5));
  const pitcherSurf = 90;
  // ピッチャーが右のコップは、絵を左右反対にする
  return (
    <g transform={dir < 0 ? `translate(${FRAME_W} 0) scale(-1 1)` : undefined}>
      <defs>
        <pattern id={`${uid}tile`} width="26" height="26" patternUnits="userSpaceOnUse">
          <rect width="26" height="26" fill="#fdf6e8" />
          <path d="M26 0 V26 H0" fill="none" stroke="#efe2c8" strokeWidth="1.5" />
        </pattern>
        <clipPath id={`${uid}pit`}>
          <path d={PITCHER} />
        </clipPath>
      </defs>
      {/* 壁と机（見える横幅いっぱい） */}
      <rect x="-40" width={FRAME_W + 80} height={TABLE} fill={mine ? `url(#${uid}tile)` : "#f6f1e6"} />
      <rect x="-40" y={TABLE} width={FRAME_W + 80} height={FRAME_H - TABLE} fill="#c98d55" />
      <line x1="-40" x2={FRAME_W + 40} y1={TABLE} y2={TABLE} stroke="#9c6534" strokeWidth="2.5" />

      {spilled && <ellipse cx={CX} cy={TABLE + 2} rx={half + 26} ry="5" style={JUICE} opacity="0.9" />}
      <path d={glass} fill="#e6f4ff" opacity="0.55" />
      {level > 0 && <path d={liquid} style={JUICE} />}
      {level > 0 && <path d={liquid} fill="none" style={JUICE_LIGHT} strokeWidth="2" opacity="0.8" />}
      {/* 足（足つきのグラス）と、底の板 */}
      {sh.stem > 0 && <path d={`M${CX - 3} ${base} V${BOTTOM} M${CX + 3} ${base} V${BOTTOM}`} stroke="var(--ink)" strokeWidth="3" fill="none" />}
      {sh.stem > 0 ? (
        <ellipse cx={CX} cy={TABLE - 4} rx="22" ry="4" fill="#d8ecfb" stroke="var(--ink)" strokeWidth="3" />
      ) : (
        <rect x={xL(0) - 3} y={BOTTOM} width={xR(0) - xL(0) + 6} height={TABLE - BOTTOM} rx="2" fill="#d8ecfb" stroke="var(--ink)" strokeWidth="3" />
      )}
      {sh.handle && <path d={`M${x1} ${yOf(0.8)} C${x1 + 14} ${yOf(0.8)} ${x1 + 14} ${yOf(0.25)} ${x1} ${yOf(0.25)}`} stroke="var(--ink)" strokeWidth="5" fill="none" strokeLinecap="round" />}
      <path d={`M${wall(xL, 0, 1).join(" L")} M${wall(xR, 0, 1).join(" L")}`} stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {sh.stem > 0 && <path d={`M${xL(0)} ${base} H${xR(0)}`} stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />}
      <path d={`M${wall((h) => xL(h) + 7, 0.25, 0.85).join(" L")}`} stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.7" />
      {spilled && <path d={`M${x0 - 1} ${rimY - 2} L${x0 - 5} ${TABLE} M${x1 + 1} ${rimY - 2} L${x1 + 5} ${TABLE}`} style={JUICE_LINE} strokeWidth="5" strokeLinecap="round" fill="none" />}

      {flow > 0 && (
        <>
          <path d={`M${SPOUT.x} ${SPOUT.y} Q ${SPOUT.x + 12 + flow * 8 + wob} ${SPOUT.y + 2} ${landX} ${topY}`} style={JUICE_LINE} strokeWidth={sw} fill="none" strokeLinecap="round" />
          <path d={`M${SPOUT.x + 1} ${SPOUT.y} Q ${SPOUT.x + 11 + flow * 8 + wob} ${SPOUT.y + 2} ${landX - sw * 0.2} ${topY}`} style={JUICE_LIGHT} strokeWidth={sw * 0.3} fill="none" strokeLinecap="round" opacity="0.8" />
        </>
      )}

      {/* ピッチャー（左上。コップより大きい。注ぎ口を軸に傾く。中のジュースはいつも水平） */}
      <g transform={`rotate(${lean} ${SPOUT.x} ${SPOUT.y}) ${PIT_T}`}>
        <path d="M66 74 C44 72 44 116 66 114" stroke="var(--ink)" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d={PITCHER} fill="#eef7ff" />
        <g clipPath={`url(#${uid}pit)`}>
          <rect x="0" y={pitcherSurf} width="200" height="200" style={JUICE} transform={`rotate(${-lean} 86 ${pitcherSurf})`} />
          <rect x="0" y={pitcherSurf} width="200" height="3" style={{ fill: "color-mix(in srgb, var(--seat) 45%, #fff)" }} transform={`rotate(${-lean} 86 ${pitcherSurf})`} />
        </g>
        <path d="M73 70 L73 120" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
        <path d={PITCHER} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="90" cy="100" r="12" fill="#fff" stroke="var(--ink)" strokeWidth="2" />
        <DrinkArt kind={drink} x={90} y={100} />
      </g>
    </g>
  );
}

/** ジュースの色は、その人の色（--seat） */
const JUICE = { fill: "var(--seat)" };
const JUICE_LINE = { stroke: "var(--seat)" };
const JUICE_LIGHT = { stroke: "color-mix(in srgb, var(--seat) 45%, #fff)" };

const r2 = (v: number) => Math.round(v * 100) / 100;

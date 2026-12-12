import { useMemo, useRef, useState } from "react";
import { useTilt } from "../../platform/sensor";
import { TimeBar, useFrame, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { cupOf, JUICES, LAG, OVERFLOW, pourOf, RATES, scoreOf, SIZE_NAMES, TIME } from "./rules";
import "./style.css";

/** コップ（絵の中）：大きさごとの幅。高さはどれも同じ */
const CUP_W = [70, 96, 124];
const CUP = { bottom: 232, height: 128 };

export function Play({ seed, onDone }: ChallengePlayProps) {
  const cup = useMemo(() => cupOf(seed), [seed]);
  const color = JUICES[cup.juice].color;
  const tilt = useTilt({ degPerPx: 0.3 });
  const sim = useRef({ t: 0, flow: 0, level: 0, over: false });
  const [view, setView] = useState({ t: 0, flow: 0, level: 0, gamma: 0 });
  const [result, setResult] = useState<number | null>(null);

  const finish = () => {
    const s = sim.current;
    if (s.over) return;
    s.over = true;
    const score = scoreOf(cup, s.level);
    setResult(score);
    setTimeout(() => onDone(score), 1400);
  };

  useFrame((dt) => {
    const s = sim.current;
    if (s.over) return;
    s.t += dt;
    const gamma = tilt.read().gamma;
    s.flow += (pourOf(gamma) - s.flow) * Math.min(1, dt / LAG);
    if (s.flow < 0.005) s.flow = 0;
    s.level += s.flow * RATES[cup.size] * dt;
    setView({ t: s.t, flow: s.flow, level: s.level, gamma });
    if (s.level > 100 || s.t >= TIME) finish();
  }, result === null);

  const w = CUP_W[cup.size];
  const left = 162 - w / 2;
  const fillH = (Math.min(100, view.level) / 100) * CUP.height;
  const lineY = CUP.bottom - (cup.target / 100) * CUP.height;
  // ピッチャーの傾き（絵）：右の端を下げた分だけ、右へ傾ける
  const lean = Math.max(-8, Math.min(70, view.gamma * 1.6));
  const overflowed = result === OVERFLOW && view.level > 100;
  return (
    <>
      <TimeBar left={TIME - view.t} total={TIME} />
      <p className="kit-sub">
        {SIZE_NAMES[cup.size]}コップに{JUICES[cup.juice].name}ジュース。線は {cup.target}％
      </p>
      <div className="jc-stage" {...tilt.drag}>
        <svg viewBox="0 0 260 250" aria-label={`線は${cup.target}％、いま${Math.round(view.level)}％`}>
          {/* 流れ */}
          {view.flow > 0 && (
            <path
              d={`M96 74 Q ${120 + view.flow * 10} 90 ${left + w * 0.3} ${CUP.bottom - fillH}`}
              stroke={color}
              strokeWidth={2 + view.flow * 10}
              fill="none"
              strokeLinecap="round"
            />
          )}
          {/* ピッチャー（左上。注ぎ口を軸に傾く） */}
          <g transform={`rotate(${lean} 96 74)`}>
            <path d="M30 30 h52 l14 44 h-14 v6 l-8 46 h-44 l-8 -46 v-6 z" fill="#e8f4ff" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
            <path d="M28 52 q-18 10 0 34" stroke="var(--ink)" strokeWidth="4" fill="none" />
            <rect x="36" y="64" width="46" height="56" rx="6" fill={color} opacity="0.85" />
          </g>
          {/* コップ */}
          <rect x={left} y={CUP.bottom - fillH} width={w} height={fillH} fill={color} />
          <line x1={left - 10} x2={left + w + 10} y1={lineY} y2={lineY} stroke="var(--alert)" strokeWidth="3" strokeDasharray="7 4" />
          <path
            d={`M${left} ${CUP.bottom - CUP.height - 6} V${CUP.bottom} H${left + w} V${CUP.bottom - CUP.height - 6}`}
            fill="none"
            stroke="var(--ink)"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          {overflowed && (
            <text x="190" y="40" textAnchor="middle" fontSize="22" fontWeight="bold" fill="var(--alert)">
              あふれた！
            </text>
          )}
        </svg>
      </div>
      <p className="kit-msg">
        {result !== null ? (overflowed ? `あふれた… ${OVERFLOW}点` : `ずれ ${result.toFixed(1)}点`) : `いま ${Math.min(100, view.level).toFixed(0)}％`}
      </p>
      <button type="button" className="kit-btn is-primary is-big jc-done" disabled={result !== null || view.level <= 0} onPointerDown={finish}>
        できた！
      </button>
    </>
  );
}

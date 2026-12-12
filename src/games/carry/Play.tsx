import { useMemo, useRef, useState } from "react";
import { useTilt } from "../../platform/sensor";
import { TimeBar, useFrame, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { useGhosts } from "../../platform/live";
import { blocksAt, gustsOf, MAX_BLOCKS, pushOf, stepTower, TIME, windAt, type Tower } from "./rules";
import "./style.css";

const BLOCK_COLORS = ["#f0605a", "#f4c93c", "#4f9be8", "#5cc98a", "#b07ad9", "#f59a23", "#4fc3c9"];
/** 積み木1つの大きさ（絵の中） */
const BW = 46;
const BH = 22;
/** お盆の真ん中（絵の中） */
const TRAY = { x: 130, y: 236 };

export function Play({ seed, onDone }: ChallengePlayProps) {
  const gusts = useMemo(() => gustsOf(seed), [seed]);
  const tilt = useTilt({ degPerPx: 0.25 });
  const sim = useRef({ t: 0, tower: { x: 0, v: 0 } as Tower, over: false });
  const [view, setView] = useState({ t: 0, x: 0, gamma: 0, wind: 0 });
  const [result, setResult] = useState<{ score: number; fell: boolean } | null>(null);

  useFrame((dt) => {
    const s = sim.current;
    if (s.over) return;
    s.t = Math.min(TIME, s.t + dt);
    const gamma = tilt.read().gamma;
    const wind = windAt(gusts, s.t);
    s.tower = stepTower(s.tower, pushOf(gamma), wind, blocksAt(s.t), dt);
    const fell = Math.abs(s.tower.x) >= 1;
    setView({ t: s.t, x: Math.max(-1, Math.min(1, s.tower.x)), gamma, wind });
    if (fell || s.t >= TIME) {
      s.over = true;
      const score = Math.round(s.t * 10) / 10;
      setResult({ score, fell });
      setTimeout(() => onDone(score), 1400);
    }
  }, result === null);

  const blocks = blocksAt(view.t);
  // ゴースト：ほかの人のタワーのかたむき（[かたむき, 倒れたら 1]）。下のメーターに席の色で出す
  const ghosts = useGhosts<[number, number]>([Math.round(view.x * 50) / 50, result?.fell ? 1 : 0]);
  // お盆の傾き（絵）とタワーのかたむき（倒れたら横に）
  const trayDeg = Math.max(-20, Math.min(20, view.gamma));
  const lean = result?.fell ? Math.sign(view.x) * 80 : view.x * 32;
  return (
    <>
      <TimeBar left={TIME - view.t} total={TIME} />
      <div className="cr-stage" {...tilt.drag}>
        <svg viewBox="0 0 260 260" aria-label={`積み木${blocks}個`}>
          {/* 風（向きと強さ） */}
          <g className="cr-wind" opacity={Math.min(1, Math.abs(view.wind) * 1.4)} transform={view.wind < 0 ? "translate(260 0) scale(-1 1)" : undefined}>
            {[60, 100, 140].map((y, i) => (
              <path key={y} d={`M${8 + i * 6} ${y} h44 l-10 -8 M${52 + i * 6} ${y} l-10 8`} stroke="#7fb6e0" strokeWidth="5" fill="none" strokeLinecap="round" />
            ))}
          </g>
          <g transform={`rotate(${trayDeg} ${TRAY.x} ${TRAY.y})`}>
            <g transform={`rotate(${lean} ${result?.fell ? TRAY.x + (Math.sign(view.x) * BW) / 2 : TRAY.x} ${TRAY.y - 6})`}>
              {Array.from({ length: MAX_BLOCKS }, (_, i) => (
                <rect
                  key={i}
                  x={TRAY.x - BW / 2}
                  y={TRAY.y - 6 - (i + 1) * BH}
                  width={BW}
                  height={BH - 2}
                  rx="4"
                  fill={BLOCK_COLORS[i]}
                  stroke="var(--ink)"
                  strokeWidth="2"
                  opacity={i < blocks ? 1 : 0}
                />
              ))}
            </g>
            <rect x={TRAY.x - 100} y={TRAY.y - 6} width="200" height="12" rx="6" fill="#b5835a" stroke="var(--ink)" strokeWidth="2" />
          </g>
        </svg>
      </div>
      <div className="cr-meter" aria-hidden>
        {Object.entries(ghosts).map(([seat, g]) =>
          Array.isArray(g) && Number.isFinite(g[0]) ? (
            <span key={seat} className={`cr-meter-mark ch-ghost seat-c${seat}` + (g[1] ? " is-fell" : "")} style={{ left: `${50 + Math.max(-1, Math.min(1, g[0])) * 50}%` }} />
          ) : null,
        )}
        <span className="cr-meter-mark" style={{ left: `${50 + view.x * 50}%` }} />
      </div>
      <p className="kit-msg">
        {result ? (result.fell ? `ガシャーン！ ${result.score.toFixed(1)}秒` : `最後まで持ちこたえた！ ${TIME}秒`) : `積み木 ${blocks}個 ／ ${view.t.toFixed(1)}秒`}
      </p>
    </>
  );
}

import { useMemo, useRef, useState } from "react";
import { useTilt } from "../../platform/sensor";
import { TimeBar, useFrame, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { angleOf, HOLD, targetAt, taskOf, TIME, TOLERANCE } from "./rules";
import "./style.css";

/** 分度器の中心と半径（絵の中） */
const O = { x: 24, y: 186 };
const R = 168;
const at = (deg: number, r = R) => {
  const a = (deg * Math.PI) / 180;
  return { x: O.x + r * Math.cos(a), y: O.y - r * Math.sin(a) };
};

export function Play({ seed, round, onDone }: ChallengePlayProps) {
  const task = useMemo(() => taskOf(seed, round), [seed, round]);
  const tilt = useTilt({ upRaises: true, degPerPx: 0.5 });
  const [view, setView] = useState({ t: 0, angle: 0, target: task.base, hold: 0 });
  const [done, setDone] = useState<number | null>(null);
  const sim = useRef({ t: 0, hold: 0, over: false });

  useFrame((dt) => {
    const s = sim.current;
    if (s.over) return;
    s.t += dt;
    const angle = angleOf(tilt.read().beta);
    const target = targetAt(task, s.t);
    s.hold = Math.abs(angle - target) <= TOLERANCE ? s.hold + dt : 0;
    let end: number | null = null;
    if (s.hold >= HOLD) end = s.t;
    else if (s.t >= TIME) end = TIME;
    setView({ t: s.t, angle, target, hold: s.hold });
    if (end !== null) {
      s.over = true;
      setDone(end);
      setTimeout(() => onDone(end), 1200);
    }
  }, done === null);

  const lo = at(view.target - TOLERANCE);
  const hi = at(view.target + TOLERANCE);
  const inside = view.hold > 0;
  const tip = at(view.angle, R - 8);
  return (
    <>
      <TimeBar left={TIME - view.t} total={TIME} />
      <div className="ag-read">
        <span className="ag-box">
          <small>お題</small>
          {Math.round(view.target)}°
        </span>
        <span className={"ag-box is-now" + (inside ? " is-in" : "")}>
          <small>いま</small>
          {Math.round(view.angle)}°
        </span>
      </div>
      <div className="ag-stage" {...tilt.drag}>
        <svg viewBox="0 0 210 200" aria-label={`お題 ${Math.round(view.target)}度、いま ${Math.round(view.angle)}度`}>
          <path d={`M${O.x} ${O.y} L${O.x + R} ${O.y} A${R} ${R} 0 0 0 ${O.x} ${O.y - R} Z`} fill="#fff8e6" stroke="var(--ink)" strokeWidth="2" />
          {Array.from({ length: 19 }, (_, i) => {
            const a = at(i * 5, R);
            const b = at(i * 5, i % 3 === 0 ? R - 14 : R - 7);
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--ink)" strokeWidth={i % 3 === 0 ? 2 : 1} />;
          })}
          {[0, 30, 60, 90].map((d) => {
            const p = at(Math.min(84, Math.max(5, d)), R - 28);
            return (
              <text key={d} x={p.x} y={p.y + 4} textAnchor="middle" fontSize="11" fill="var(--ink-dim)">
                {d}
              </text>
            );
          })}
          <path d={`M${O.x} ${O.y} L${lo.x} ${lo.y} A${R} ${R} 0 0 0 ${hi.x} ${hi.y} Z`} fill="#5cc98a" opacity="0.75" />
          <line x1={O.x} y1={O.y} x2={tip.x} y2={tip.y} stroke={inside ? "#1f8a50" : "var(--alert)"} strokeWidth="9" strokeLinecap="round" />
          <circle cx={O.x} cy={O.y} r="8" fill="var(--ink)" />
        </svg>
      </div>
      <div className="ag-hold" aria-hidden>
        <span style={{ width: `${Math.min(1, view.hold / HOLD) * 100}%` }} />
      </div>
      <p className="kit-msg">{done !== null ? (done < TIME ? `クリア！ ${done.toFixed(2)}秒` : "時間切れ") : inside ? "そのまま止めて！" : "スマホの上の端を起こして合わせよう"}</p>
    </>
  );
}

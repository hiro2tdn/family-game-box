import { useState } from "react";
import { useClock, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { pointsAt, THROWS } from "./rules";

/** 0→1→0 と動く位置（speed は1びょうに何往復か） */
const swing = (t: number, speed: number) => {
  const x = (t * speed) % 2;
  return x < 1 ? x : 2 - x;
};

export function Play({ seed, onDone }: ChallengePlayProps) {
  const [hits, setHits] = useState<{ x: number; y: number; pts: number }[]>([]);
  const [x, setX] = useState<number | null>(null);
  const [phaseStart, setPhaseStart] = useState(0);
  const t = useClock(hits.length < THROWS);
  const speed = 0.9 + ((seed % 7) / 7) * 0.4 + hits.length * 0.15;
  const cur = swing(t - phaseStart, speed);
  const tap = () => {
    if (hits.length >= THROWS) return;
    if (x === null) {
      setX(cur);
      setPhaseStart(t);
      return;
    }
    const d = Math.hypot(x - 0.5, cur - 0.5) * 2;
    const next = [...hits, { x, y: cur, pts: pointsAt(d) }];
    setHits(next);
    setX(null);
    setPhaseStart(t);
    if (next.length >= THROWS) setTimeout(() => onDone(next.reduce((a, h) => a + h.pts, 0)), 1200);
  };
  const lineX = x ?? cur;
  return (
    <>
      <p className="kit-sub">
        {Math.min(hits.length + 1, THROWS)} / {THROWS} 投め　合計 {hits.reduce((a, h) => a + h.pts, 0)} 点
      </p>
      <svg viewBox="0 0 100 100" style={{ width: "min(90cqw, 62cqh)", touchAction: "manipulation" }} onPointerDown={tap} role="button" aria-label="とめる">
        <rect width="100" height="100" rx="8" fill="#e9f2d8" />
        {[48, 35, 22.5, 12.5, 5].map((r, k) => (
          <circle key={r} cx="50" cy="50" r={r} fill={["#fff", "#3f7fc8", "#fff", "#d4463c", "#f2c230"][k]} stroke="#26324f" strokeWidth="1" />
        ))}
        {hits.map((h, k) => (
          <g key={k}>
            <circle cx={h.x * 100} cy={h.y * 100} r="2.6" fill="#26324f" />
            <text x={h.x * 100 + 3} y={h.y * 100 - 3} fontSize="6" fontWeight="700" fill="#26324f">{h.pts}</text>
          </g>
        ))}
        {hits.length < THROWS && (
          <>
            <line x1={lineX * 100} x2={lineX * 100} y1="0" y2="100" stroke="#d4463c" strokeWidth="1.2" />
            {x !== null && <line x1="0" x2="100" y1={cur * 100} y2={cur * 100} stroke="#d4463c" strokeWidth="1.2" />}
          </>
        )}
      </svg>
      <button type="button" className="kit-btn is-primary is-big" onPointerDown={tap} disabled={hits.length >= THROWS}>
        {x === null ? "よこをとめる" : "たてをとめる"}
      </button>
    </>
  );
}

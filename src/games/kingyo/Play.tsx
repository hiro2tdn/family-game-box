import { useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { fishAt, fishOf, POI, R, TIME } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const fish = useMemo(() => fishOf(seed), [seed]);
  const [uses, setUses] = useState(0);
  const [score, setScore] = useState(0);
  const [splash, setSplash] = useState<{ x: number; y: number; ok: boolean } | null>(null);
  /** すくった時間（そのきんぎょは2びょういない） */
  const gone = useRef(new Map<number, number>());
  const sent = useRef(false);
  const finish = (v: number) => {
    if (!sent.current) {
      sent.current = true;
      onDone(v);
    }
  };
  const left = useTimeLimit(TIME, () => finish(score), uses < POI);
  const t = TIME - left;
  const svg = useRef<SVGSVGElement>(null);
  const visible = (i: number) => !(gone.current.has(i) && t - gone.current.get(i)! < 2);
  const scoop = (e: React.PointerEvent<SVGSVGElement>) => {
    if (uses >= POI || left <= 0) return;
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 120;
    const hit = fish.findIndex((f, i) => visible(i) && Math.hypot(fishAt(f, t).x - x, fishAt(f, t).y - y) <= R);
    const s = score + (hit >= 0 ? (fish[hit].black ? 3 : 1) : 0);
    if (hit >= 0) gone.current.set(hit, t);
    setScore(s);
    setSplash({ x, y, ok: hit >= 0 });
    const u = uses + 1;
    setUses(u);
    if (u >= POI) setTimeout(() => finish(s), 800);
  };
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">
        {score} 点　ポイ のこり {POI - uses}
      </p>
      <svg ref={svg} viewBox="0 0 100 120" style={{ height: "62cqh", maxWidth: "92cqw", background: "#7cc0e8", borderRadius: "50%", border: "4px solid #3f7fc8", touchAction: "none" }} onPointerDown={scoop}>
        {fish.map((f, i) => {
          if (!visible(i)) return null;
          const p = fishAt(f, t);
          const dir = Math.cos(f.w * t + f.p) * f.w >= 0 ? 1 : -1;
          return (
            <g key={i} transform={`translate(${p.x} ${p.y}) scale(${dir} 1)`}>
              <path d="M-9 0 L-14 -5 L-14 5z" fill={f.black ? "#26324f" : "#e0553c"} />
              <ellipse rx="8" ry="5" fill={f.black ? "#26324f" : "#e0553c"} />
              <circle cx="4" cy="-1.5" r="1.2" fill="#fff" />
            </g>
          );
        })}
        {splash && <circle cx={splash.x} cy={splash.y} r={R} fill="none" stroke={splash.ok ? "#fff" : "#26324f"} strokeWidth="1.5" strokeDasharray="2 2" />}
      </svg>
      {uses >= POI && <p className="kit-lead">ポイがやぶれた！</p>}
    </>
  );
}

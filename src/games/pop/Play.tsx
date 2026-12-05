import { useMemo, useRef } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { balloonsOf, COLOR_NAMES, COLORS, targetAt, TIME } from "./rules";

const W = 100;
const H = 140;

export function Play({ seed, onDone }: ChallengePlayProps) {
  const balloons = useMemo(() => balloonsOf(seed), [seed]);
  const popped = useRef(new Set<number>());
  const score = useRef(0);
  const left = useTimeLimit(TIME, () => onDone(score.current));
  const t = TIME - left;
  const target = targetAt(seed, t);
  const tap = (i: number) => {
    if (popped.current.has(i) || left <= 0) return;
    popped.current.add(i);
    score.current += balloons[i].color === targetAt(seed, t) ? 1 : -1;
  };
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-lead" style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ display: "inline-block", width: 22, height: 26, borderRadius: "50%", background: COLORS[target], border: "2px solid #26324f" }} />
        {COLOR_NAMES[target]}をわる！　{score.current}点
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ height: "64cqh", maxWidth: "92cqw", background: "#dcedf8", borderRadius: 14, touchAction: "manipulation" }}>
        {balloons.map((b, i) => {
          if (t < b.at || popped.current.has(i)) return null;
          const y = H + 10 - (t - b.at) * b.speed * H;
          if (y < -20) return null;
          return (
            <g key={i} transform={`translate(${b.x * W} ${y})`} onPointerDown={() => tap(i)} style={{ cursor: "pointer" }}>
              <ellipse rx="8" ry="10" fill={COLORS[b.color]} stroke="#26324f" strokeWidth="1" />
              <ellipse cx="-3" cy="-4" rx="2" ry="3" fill="#fff" opacity="0.5" />
              <path d="M0 10 q-2 5 0 10" stroke="#26324f" strokeWidth="0.6" fill="none" />
            </g>
          );
        })}
      </svg>
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChallengePlayProps, ChallengeShotProps } from "../../platform/ui/ChallengeBoard";
import { PARTS, scoreOf, targetsOf } from "./rules";

const ink = "#26324f";
function Part({ k, x, y }: { k: number; x: number; y: number }) {
  if (k <= 1) return <path d={`M${x - 7} ${y + 1} Q${x} ${y - 4} ${x + 7} ${y + 1}`} stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" />;
  if (k <= 3)
    return (
      <g>
        <ellipse cx={x} cy={y} rx="5.5" ry="4" fill="#fff" stroke={ink} strokeWidth="1.6" />
        <circle cx={x} cy={y} r="2.4" fill={ink} />
      </g>
    );
  if (k === 4) return <path d={`M${x} ${y - 7} Q${x - 4} ${y + 2} ${x - 3} ${y + 3} Q${x} ${y + 5} ${x + 3} ${y + 3}`} stroke={ink} strokeWidth="1.8" fill="#f0b48a" strokeLinejoin="round" />;
  return <path d={`M${x - 9} ${y - 2} Q${x} ${y + 8} ${x + 9} ${y - 2}z`} fill="#d4463c" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />;
}

export function Play({ seed, onDone }: ChallengePlayProps) {
  const targets = useMemo(() => targetsOf(seed), [seed]);
  const [phase, setPhase] = useState<"look" | "place" | "show">("look");
  const [placed, setPlaced] = useState<[number, number][]>([]);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (phase !== "look") return;
    const t = setTimeout(() => setPhase("place"), 3000);
    return () => clearTimeout(t);
  }, [phase]);
  const score = placed.length === PARTS.length ? scoreOf(targets, placed) : 0;
  const tap = (e: React.PointerEvent<SVGSVGElement>) => {
    if (phase !== "place") return;
    const r = svg.current!.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * 100 * 10) / 10;
    const y = Math.round(((e.clientY - r.top) / r.height) * 120 * 10) / 10;
    const next = [...placed, [x, y] as [number, number]];
    setPlaced(next);
    if (next.length === PARTS.length) {
      setPhase("show");
      setTimeout(() => onDone(scoreOf(targets, next), next), 2200);
    }
  };
  const showFace = phase !== "place";
  return (
    <>
      <p className="kit-lead">{phase === "look" ? "顔を覚えてね" : phase === "place" ? `「${PARTS[placed.length]}」をおこう` : `${score} 点！`}</p>
      <svg ref={svg} viewBox="0 0 100 120" style={{ height: "62cqh", maxWidth: "90cqw", touchAction: "none", background: "#fff8ec", borderRadius: 16, border: "2px dashed #d8d2bd" }} onPointerDown={tap}>
        {showFace && <ellipse cx="50" cy="66" rx="40" ry="48" fill="#f6d7b8" stroke={ink} strokeWidth="2" />}
        {phase === "look" && targets.map(([x, y], k) => <Part key={k} k={k} x={x} y={y} />)}
        {phase === "show" && targets.map(([x, y], k) => <circle key={`t${k}`} cx={x} cy={y} r="2" fill="#3a9a5c" opacity="0.8" />)}
        {placed.map(([x, y], k) => <Part key={k} k={k} x={x} y={y} />)}
      </svg>
      <p className="kit-sub">{phase === "show" ? "緑の点が正しい場所" : `${placed.length} / ${PARTS.length}`}</p>
    </>
  );
}

/** 置いたパーツ（[x, y] が PARTS の順に並ぶ）。ちがう形なら null */
function placedOf(shot: unknown): [number, number][] | null {
  if (!Array.isArray(shot) || shot.length !== PARTS.length) return null;
  const ok = shot.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === "number" && Number.isFinite(v)));
  return ok ? (shot as [number, number][]) : null;
}

/** ラウンドの結果の絵：その人が作った顔（緑の点が正しい場所） */
export function Shot({ shot, seed }: ChallengeShotProps) {
  const targets = useMemo(() => targetsOf(seed), [seed]);
  const placed = placedOf(shot);
  return (
    <svg viewBox="0 0 100 120" aria-label="作った顔">
      <ellipse cx="50" cy="66" rx="40" ry="48" fill="#f6d7b8" stroke={ink} strokeWidth="2" />
      {targets.map(([x, y], k) => (
        <circle key={`t${k}`} cx={x} cy={y} r="2" fill="#3a9a5c" opacity="0.8" />
      ))}
      {placed?.map(([x, y], k) => <Part key={k} k={k} x={x} y={y} />)}
    </svg>
  );
}

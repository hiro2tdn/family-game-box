import { useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { dropsOf, TIME } from "./rules";

const W = 100;
const H = 140;
const BASKET = 22;
const COLORS = ["#d4463c", "#f2c230", "#8a5cc8"];

export function Play({ seed, onDone }: ChallengePlayProps) {
  const drops = useMemo(() => dropsOf(seed), [seed]);
  const [x, setX] = useState(0.5);
  const xRef = useRef(0.5);
  const caught = useRef(new Set<number>());
  const missed = useRef(new Set<number>());
  const score = useRef(0);
  const left = useTimeLimit(TIME, () => onDone(score.current));
  const t = TIME - left;
  const svg = useRef<SVGSVGElement>(null);
  // 落ちてくるものの位置。かごの高さに来たときに、うけたか決める
  const shown: { i: number; y: number }[] = [];
  drops.forEach((d, i) => {
    if (t < d.at || caught.current.has(i) || missed.current.has(i)) return;
    const y = (t - d.at) * d.speed * H;
    if (y >= H - 16) {
      if (Math.abs(d.x - xRef.current) * W <= BASKET / 2 + 3) {
        caught.current.add(i);
        score.current += d.kind === 3 ? -2 : 1;
      } else missed.current.add(i);
      return;
    }
    shown.push({ i, y });
  });
  const move = (clientX: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r) return;
    const nx = Math.max(0.1, Math.min(0.9, (clientX - r.left) / r.width));
    xRef.current = nx;
    setX(nx);
  };
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">{score.current} 点</p>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: `min(92cqw, 66cqh * ${W} / ${H})`, touchAction: "none", background: "#dcedf8", borderRadius: 14 }}
        onPointerDown={(e) => move(e.clientX)}
        onPointerMove={(e) => (e.buttons || e.pointerType === "touch") && move(e.clientX)}
        aria-label="かごを動かすところ"
      >
        {shown.map(({ i, y }) => {
          const d = drops[i];
          return d.kind === 3 ? (
            <g key={i} transform={`translate(${d.x * W} ${y})`}>
              <circle r="5" fill="#7a4a1e" />
              {Array.from({ length: 8 }, (_, k) => (
                <path key={k} d="M0 -5 L0 -8" stroke="#5b3b22" strokeWidth="1.4" transform={`rotate(${k * 45})`} />
              ))}
            </g>
          ) : (
            <g key={i} transform={`translate(${d.x * W} ${y})`}>
              <circle r="5" fill={COLORS[d.kind]} stroke="#26324f" strokeWidth="0.8" />
              <path d="M0 -5 q2 -3 4 -3" stroke="#3a9a5c" strokeWidth="1.2" fill="none" />
            </g>
          );
        })}
        <path d={`M${x * W - BASKET / 2} ${H - 16} h${BASKET} l-3 12 h${-BASKET + 6}z`} fill="#c99a55" stroke="#26324f" strokeWidth="1.2" />
      </svg>
    </>
  );
}

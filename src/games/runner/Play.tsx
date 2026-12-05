import { useEffect, useMemo, useRef, useState } from "react";
import { useClock, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { obstaclesOf, TIME } from "./rules";

const W = 120;
const H = 60;
const DOG_X = 20;
const JUMP = 0.62;

export function Play({ seed, onDone }: ChallengePlayProps) {
  const obs = useMemo(() => obstaclesOf(seed), [seed]);
  const [over, setOver] = useState<number | null>(null);
  const t = useClock(over === null);
  const jumpAt = useRef(-10);
  const sent = useRef(false);
  // じゃまものの位置：at びょうにいぬの場所に来る。速さはだんだん上がる
  const speed = 55 + t * 1.2;
  const jt = t - jumpAt.current;
  const dogY = jt >= 0 && jt < JUMP ? Math.sin((jt / JUMP) * Math.PI) * 28 : 0;
  const hit = obs.find((o) => Math.abs((o.at - t) * speed) < 6 && dogY < (o.tall ? 16 : 9));
  useEffect(() => {
    if (sent.current) return;
    if (hit || t >= TIME) {
      sent.current = true;
      const v = Math.min(t, TIME);
      setOver(v);
      setTimeout(() => onDone(v), 1000);
    }
  }, [hit, t, onDone]);
  const jump = () => {
    if (over === null && t - jumpAt.current >= JUMP) jumpAt.current = t;
  };
  return (
    <>
      <p className="kit-big">{(over ?? t).toFixed(1)}<small style={{ fontSize: "1rem" }}>びょう</small></p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "92cqw", touchAction: "manipulation", background: "#dcedf8", borderRadius: 12 }} onPointerDown={jump} role="button" aria-label="ジャンプ">
        <rect y={H - 8} width={W} height="8" fill="#8bc46a" />
        {obs.map((o, k) => {
          const x = DOG_X + (o.at - t) * speed;
          if (x < -10 || x > W + 10) return null;
          return <rect key={k} x={x - 4} y={H - 8 - (o.tall ? 16 : 9)} width="8" height={o.tall ? 16 : 9} rx="2" fill="#a0662e" stroke="#26324f" strokeWidth="0.8" />;
        })}
        <g transform={`translate(${DOG_X} ${H - 8 - dogY})`}>
          <ellipse cx="0" cy="-6" rx="8" ry="5.5" fill="#e6b27a" stroke="#26324f" strokeWidth="0.8" />
          <circle cx="7" cy="-11" r="4.5" fill="#e6b27a" stroke="#26324f" strokeWidth="0.8" />
          <circle cx="8.5" cy="-12" r="0.9" fill="#26324f" />
          <ellipse cx="4.5" cy="-13" rx="1.6" ry="3" fill="#b07a46" />
        </g>
        {over !== null && <text x={W / 2} y="24" textAnchor="middle" fontSize="10" fontWeight="700" fill="#d4463c">{over >= TIME ? "ゴール！" : "ぶつかった！"}</text>}
      </svg>
      <button type="button" className="kit-btn is-primary is-big" onPointerDown={jump} disabled={over !== null}>
        ジャンプ
      </button>
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { useClock, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { useGhosts } from "../../platform/live";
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
  // じゃまものの位置：at 秒にいぬの場所に来る。速さはだんだん上がる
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
  // ゴースト：ほかの人のいぬ（{ j: 最後に跳んだ時刻, o: ぶつかった時刻（まだなら null） }）。
  // 時計はみんなほぼ同じなので、自分の時計で跳ぶ高さを出す。ぶつかった人は、その場所に残って後ろへ流れていく
  const ghosts = useGhosts<{ j: number; o: number | null }>({ j: Math.round(jumpAt.current * 100) / 100, o: over });
  const jump = () => {
    if (over === null && t - jumpAt.current >= JUMP) jumpAt.current = t;
  };
  return (
    <>
      <p className="kit-big">{(over ?? t).toFixed(1)}<small style={{ fontSize: "1rem" }}>秒</small></p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "92cqw", touchAction: "manipulation", background: "#dcedf8", borderRadius: 12 }} onPointerDown={jump} role="button" aria-label="ジャンプ">
        <rect y={H - 8} width={W} height="8" fill="#8bc46a" />
        {obs.map((o, k) => {
          const x = DOG_X + (o.at - t) * speed;
          if (x < -10 || x > W + 10) return null;
          return <rect key={k} x={x - 4} y={H - 8 - (o.tall ? 16 : 9)} width="8" height={o.tall ? 16 : 9} rx="2" fill="#a0662e" stroke="#26324f" strokeWidth="0.8" />;
        })}
        {Object.entries(ghosts).map(([seat, g]) => {
          if (!g || typeof g.j !== "number") return null;
          const o = typeof g.o === "number" ? g.o : null;
          const gt = o ?? t;
          const gj = gt - g.j;
          const gy = gj >= 0 && gj < JUMP ? Math.sin((gj / JUMP) * Math.PI) * 28 : 0;
          const gx = DOG_X + (gt - t) * speed;
          if (gx < -12) return null;
          return (
            <g key={seat} className={`ch-ghost seat-c${seat}`} transform={`translate(${gx} ${H - 8 - gy})`}>
              <ellipse cx="0" cy="-6" rx="8" ry="5.5" fill="var(--seat)" stroke="#26324f" strokeWidth="0.8" />
              <circle cx="7" cy="-11" r="4.5" fill="var(--seat)" stroke="#26324f" strokeWidth="0.8" />
            </g>
          );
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

import { useMemo, useRef, useState } from "react";
import { useTilt } from "../../platform/sensor";
import { TimeBar, useFrame, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { useGhosts } from "../../platform/live";
import { DOT, FIELD, HALF_WIDTH, nearest, outOf, pathOf, SPEED, speedOf, STUN, TIME, type Point } from "./rules";
import "./style.css";

/** ゴールとみなす、ゴールまでの残り */
const GOAL_NEAR = 10;

export function Play({ seed, round, onDone }: ChallengePlayProps) {
  const path = useMemo(() => pathOf(seed), [seed]);
  const half = HALF_WIDTH[Math.min(round, HALF_WIDTH.length - 1)];
  const tilt = useTilt({ degPerPx: 0.2 });
  const sim = useRef({ t: 0, p: { ...path[0] } as Point, check: 0, stunUntil: 0, over: false });
  const [view, setView] = useState({ t: 0, p: path[0], stunned: false, check: 0 });
  const [result, setResult] = useState<number | null>(null);

  useFrame((dt) => {
    const s = sim.current;
    if (s.over) return;
    s.t += dt;
    const stunned = s.t < s.stunUntil;
    if (!stunned) {
      const { beta, gamma } = tilt.read();
      const next = { x: s.p.x + speedOf(gamma) * SPEED * dt, y: s.p.y + speedOf(beta) * SPEED * dt };
      if (outOf(path, next, round)) {
        // ビリッ：最後に通った曲がり角へ戻る
        s.stunUntil = s.t + STUN;
        s.p = { ...path[s.check] };
      } else {
        s.p = next;
        const n = nearest(path, s.p);
        // 曲がり角を過ぎたら、そこがチェックポイント（戻らない）
        s.check = Math.max(s.check, n.seg);
        if (n.left <= GOAL_NEAR) {
          s.over = true;
          const score = Math.round(s.t * 10) / 10;
          setResult(score);
          setTimeout(() => onDone(score), 1400);
        }
      }
    }
    if (!s.over && s.t >= TIME) {
      s.over = true;
      setResult(TIME);
      setTimeout(() => onDone(TIME), 1400);
    }
    setView({ t: s.t, p: s.p, stunned: s.t < s.stunUntil, check: s.check });
  }, result === null);

  // ゴースト：ほかの人の玉の場所（[x, y]）
  const ghosts = useGhosts<[number, number]>([Math.round(view.p.x), Math.round(view.p.y)]);
  const d = path.map((q, i) => `${i ? "L" : "M"}${q.x} ${q.y}`).join(" ");
  const goal = path[path.length - 1];
  return (
    <>
      <TimeBar left={TIME - view.t} total={TIME} />
      <div className="ir-stage" {...tilt.drag}>
        <svg viewBox={`0 0 ${FIELD.w} ${FIELD.h}`} aria-label="道">
          <rect width={FIELD.w} height={FIELD.h} rx="14" fill="#2f4a3a" />
          <path d={d} stroke="#f6e7c1" strokeWidth={half * 2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d={d} stroke="#c9b48a" strokeWidth="2" strokeDasharray="6 8" fill="none" />
          {path.slice(1, -1).map((q, i) => (
            <circle key={i} cx={q.x} cy={q.y} r="5" fill={i + 1 <= view.check ? "#5cc98a" : "#c9b48a"} />
          ))}
          <text x={path[0].x} y={path[0].y + 24} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#fff">
            スタート
          </text>
          <rect x={goal.x - half} y={goal.y - 6} width={half * 2} height="12" fill="url(#ir-check)" stroke="var(--ink)" />
          <defs>
            <pattern id="ir-check" width="8" height="8" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" fill="#fff" />
              <rect width="4" height="4" fill="#222" />
              <rect x="4" y="4" width="4" height="4" fill="#222" />
            </pattern>
          </defs>
          {Object.entries(ghosts).map(([seat, g]) =>
            Array.isArray(g) && Number.isFinite(g[0]) && Number.isFinite(g[1]) ? (
              <circle key={seat} className={`ch-ghost seat-c${seat}`} cx={g[0]} cy={g[1]} r={DOT} fill="var(--seat)" stroke="#fff" strokeWidth="2" />
            ) : null,
          )}
          <circle cx={view.p.x} cy={view.p.y} r={DOT} fill={view.stunned ? "#f4c93c" : "var(--alert)"} stroke="#fff" strokeWidth="2" />
        </svg>
      </div>
      <p className="kit-msg">{result !== null ? (result < TIME ? `ゴール！ ${result.toFixed(1)}秒` : "時間切れ") : view.stunned ? "ビリッ！" : "傾けて、ゴールまで進もう"}</p>
    </>
  );
}

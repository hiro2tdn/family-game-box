import { useEffect, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { COLS, ROWS, TIME } from "./rules";

const W = 100;
const H = 140;
const PAD_W = 22;
const BR_H = 6;
const COLORS = ["#d4463c", "#ec9a22", "#f2c230", "#3a9a5c", "#3f7fc8"];

export function Play({ seed, onDone }: ChallengePlayProps) {
  const [, setTick] = useState(0);
  const g = useRef({
    bricks: Array(COLS * ROWS).fill(true) as boolean[],
    ball: { x: 50, y: 100, vx: (seed % 2 ? 1 : -1) * 38, vy: -52 },
    pad: 50,
    wait: 1.0,
    broken: 0,
  });
  const sent = useRef(false);
  const finish = (bonus: number) => {
    if (sent.current) return;
    sent.current = true;
    onDone(g.current.broken + bonus);
  };
  const left = useTimeLimit(TIME, () => finish(0));
  const leftRef = useRef(left);
  leftRef.current = left;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let id = 0;
    let prev = performance.now();
    const step = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const s = g.current;
      if (s.wait > 0) {
        s.wait -= dt;
        s.ball = { x: s.pad, y: H - 16, vx: s.ball.vx, vy: -Math.abs(s.ball.vy) };
      } else if (!s.bricks.every((b) => !b)) {
        const b = s.ball;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x < 2 || b.x > W - 2) b.vx = -b.vx;
        if (b.y < 2) b.vy = Math.abs(b.vy);
        // 板
        if (b.vy > 0 && b.y > H - 12 && b.y < H - 6 && Math.abs(b.x - s.pad) < PAD_W / 2 + 2) {
          b.vy = -Math.abs(b.vy) * 1.02;
          b.vx = ((b.x - s.pad) / (PAD_W / 2)) * 55;
        }
        // ブロック
        const bw = W / COLS;
        const c = Math.floor(b.x / bw);
        const r = Math.floor((b.y - 10) / BR_H);
        if (r >= 0 && r < ROWS && c >= 0 && c < COLS && s.bricks[r * COLS + c]) {
          s.bricks[r * COLS + c] = false;
          s.broken++;
          b.vy = -b.vy;
          // 全部こわしたら、残り時間がボーナス
          if (s.bricks.every((x) => !x)) finishRef.current(Math.round(leftRef.current));
        }
        if (b.y > H + 4) s.wait = 2.5;
      }
      setTick((x) => x + 1);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, []);
  const move = (clientX: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (r) g.current.pad = Math.max(PAD_W / 2, Math.min(W - PAD_W / 2, ((clientX - r.left) / r.width) * W));
  };
  const s = g.current;
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">{s.broken} こ</p>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: `min(92cqw, 66cqh * ${W} / ${H})`, touchAction: "none", background: "#26324f", borderRadius: 14 }}
        onPointerDown={(e) => move(e.clientX)}
        onPointerMove={(e) => move(e.clientX)}
        aria-label="板を動かすところ"
      >
        {s.bricks.map((on, i) =>
          on ? (
            <g key={i}>
              <rect x={(i % COLS) * (W / COLS) + 0.6} y={10 + Math.floor(i / COLS) * BR_H + 0.6} width={W / COLS - 1.2} height={BR_H - 1.2} rx="1" fill={COLORS[Math.floor(i / COLS)]} />
              <rect x={(i % COLS) * (W / COLS) + 0.6} y={10 + Math.floor(i / COLS) * BR_H + 0.6} width={W / COLS - 1.2} height={BR_H - 1.2} rx="1" fill="url(#g-block)" />
            </g>
          ) : null,
        )}
        <circle cx={s.ball.x} cy={s.ball.y} r="2.4" fill="#fff" />
        <circle cx={s.ball.x} cy={s.ball.y} r="2.4" fill="url(#g-ball)" />
        <rect x={s.pad - PAD_W / 2} y={H - 10} width={PAD_W} height="4" rx="2" fill="#ec9a22" />
        <rect x={s.pad - PAD_W / 2} y={H - 10} width={PAD_W} height="4" rx="2" fill="url(#g-block)" />
      </svg>
    </>
  );
}

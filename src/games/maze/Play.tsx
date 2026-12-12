import { useEffect, useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { useGhosts } from "../../platform/live";
import { DIRS4, idxOf, rcOf } from "../../platform/kit/grid";
import { mazesOf, SIZES, TIME } from "./rules";

/** やじるし（0 うえ・1 した・2 左・3 右） */
function Arrow({ d }: { d: number }) {
  const rot = [0, 180, 270, 90][d];
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M10 3 L17 15 H3z" fill="currentColor" transform={`rotate(${rot} 10 10)`} />
    </svg>
  );
}

export function Play({ seed, onDone }: ChallengePlayProps) {
  const mazes = useMemo(() => mazesOf(seed), [seed]);
  const [m, setM] = useState(0);
  const [at, setAt] = useState(0);
  const sent = useRef(false);
  const maze = mazes[Math.min(m, mazes.length - 1)];
  // ゴースト：ほかの人の今の場所（{ m: 何個目の迷路, at: マス }）。同じ迷路にいる人だけ描く
  const ghosts = useGhosts({ m, at });
  const goal = maze.cols * maze.rows - 1;
  // とちゅうの分：ゴールまでの近さ（0〜0.9）
  const partial = () => {
    const { r, c } = rcOf(maze, at);
    return Math.round(((r + c) / (maze.rows + maze.cols - 2)) * 9) / 10;
  };
  const finish = (v: number) => {
    if (sent.current) return;
    sent.current = true;
    onDone(v);
  };
  const left = useTimeLimit(TIME, () => finish(m + (m < mazes.length ? partial() : 0)));
  useEffect(() => {
    if (m >= mazes.length) finish(m);
  });
  const go = (d: number) => {
    if (!maze.open[at][d] || sent.current) return;
    const { r, c } = rcOf(maze, at);
    const j = idxOf(maze, r + DIRS4[d][0], c + DIRS4[d][1]);
    if (j === goal) {
      setM(m + 1);
      setAt(0);
    } else setAt(j);
  };
  const tapCell = (i: number) => {
    const a = rcOf(maze, at);
    const b = rcOf(maze, i);
    const d = DIRS4.findIndex(([dr, dc]) => a.r + dr === b.r && a.c + dc === b.c);
    if (d >= 0) go(d);
  };
  const S = 10;
  const W = maze.cols * S;
  const H = maze.rows * S;
  const me = rcOf(maze, at);
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">
        ゴール {m} / {SIZES.length}
      </p>
      <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} style={{ width: `min(92cqw, 52cqh * ${W} / ${H})`, background: "#f3efe2", borderRadius: 8, touchAction: "manipulation" }}>
        <rect x={(maze.cols - 1) * S + 1} y={(maze.rows - 1) * S + 1} width={S - 2} height={S - 2} fill="#f2c230" />
        {maze.open.map((o, i) => {
          const { r, c } = rcOf(maze, i);
          const x = c * S;
          const y = r * S;
          return (
            <g key={i} onClick={() => tapCell(i)}>
              <rect x={x} y={y} width={S} height={S} fill="transparent" />
              {!o[0] && <line x1={x} y1={y} x2={x + S} y2={y} stroke="#26324f" strokeWidth="1.2" strokeLinecap="round" />}
              {!o[1] && <line x1={x} y1={y + S} x2={x + S} y2={y + S} stroke="#26324f" strokeWidth="1.2" strokeLinecap="round" />}
              {!o[2] && <line x1={x} y1={y} x2={x} y2={y + S} stroke="#26324f" strokeWidth="1.2" strokeLinecap="round" />}
              {!o[3] && <line x1={x + S} y1={y} x2={x + S} y2={y + S} stroke="#26324f" strokeWidth="1.2" strokeLinecap="round" />}
            </g>
          );
        })}
        {Object.entries(ghosts).map(([seat, g]) => {
          if (!g || g.m !== m || !Number.isInteger(g.at) || g.at < 0 || g.at >= maze.open.length) return null;
          const p = rcOf(maze, g.at);
          return <circle key={seat} className={`ch-ghost seat-c${seat}`} cx={p.c * S + S / 2} cy={p.r * S + S / 2} r={S * 0.32} fill="var(--seat)" stroke="#26324f" strokeWidth="0.6" />;
        })}
        <circle cx={me.c * S + S / 2} cy={me.r * S + S / 2} r={S * 0.32} fill="#d4463c" style={{ pointerEvents: "none" }} />
        <circle cx={me.c * S + S / 2} cy={me.r * S + S / 2} r={S * 0.32} fill="url(#g-ball)" style={{ pointerEvents: "none" }} />
      </svg>
      <div className="maze-pad" style={{ display: "grid", gridTemplateColumns: "repeat(3, 56px)", gap: 6 }}>
        <span />
        <button type="button" className="kit-btn" onClick={() => go(0)} aria-label="上"><Arrow d={0} /></button>
        <span />
        <button type="button" className="kit-btn" onClick={() => go(2)} aria-label="左"><Arrow d={2} /></button>
        <span />
        <button type="button" className="kit-btn" onClick={() => go(3)} aria-label="右"><Arrow d={3} /></button>
        <span />
        <button type="button" className="kit-btn" onClick={() => go(1)} aria-label="下"><Arrow d={1} /></button>
        <span />
      </div>
    </>
  );
}

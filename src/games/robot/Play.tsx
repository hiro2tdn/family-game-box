import { useEffect, useMemo, useRef, useState } from "react";
import type { ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { GridBoard } from "../../platform/ui/GridBoard";
import { G, MAX_CMDS, PUZZLES, puzzlesOf, run, starsGot, type Cmd } from "./rules";

const NAMES: Record<Cmd, string> = { F: "前", L: "左", R: "右" };
function Bot({ dir }: { dir: number }) {
  return (
    <svg viewBox="0 0 40 40" width="80%" height="80%" style={{ transform: `rotate(${dir * 90}deg)` }} aria-label="ロボット">
      <rect x="8" y="10" width="24" height="24" rx="5" fill="#8a9bb8" stroke="#26324f" strokeWidth="2" />
      <circle cx="15" cy="20" r="3" fill="#fff" />
      <circle cx="25" cy="20" r="3" fill="#fff" />
      <path d="M20 2 L27 10 H13z" fill="#d4463c" stroke="#26324f" strokeWidth="1.5" />
    </svg>
  );
}
function Star() {
  return (
    <svg viewBox="0 0 100 100" width="60%" height="60%" aria-label="星">
      <path d="M50 10 L61 38 L91 40 L67 59 L75 88 L50 71 L25 88 L33 59 L9 40 L39 38z" fill="#f2c230" stroke="#26324f" strokeWidth="5" />
    </svg>
  );
}

export function Play({ seed, onDone }: ChallengePlayProps) {
  const puzzles = useMemo(() => puzzlesOf(seed), [seed]);
  const [k, setK] = useState(0);
  const [cmds, setCmds] = useState<Cmd[]>([]);
  const [step, setStep] = useState<number | null>(null);
  const total = useRef(0);
  const p = puzzles[Math.min(k, PUZZLES - 1)];
  const trace = useMemo(() => run(p, cmds), [p, cmds]);
  useEffect(() => {
    if (step === null) return;
    if (step < trace.length - 1) {
      const id = setTimeout(() => setStep(step + 1), 380);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => {
      total.current += starsGot(p, cmds);
      if (k + 1 >= PUZZLES) onDone(total.current);
      else {
        setK(k + 1);
        setCmds([]);
        setStep(null);
      }
    }, 1300);
    return () => clearTimeout(id);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = step === null ? { at: p.start, dir: p.dir, bump: false } : trace[step];
  const got = step === null ? [] : p.stars.filter((s) => trace.slice(0, step + 1).some((x) => x.at === s));
  const running = step !== null;
  return (
    <>
      <p className="kit-sub">
        {k + 1} / {PUZZLES} もん　星 {total.current + (running && step === trace.length - 1 ? got.length : 0)}
      </p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="44cqh"
        cell={(i) => ({
          className: p.walls.includes(i) ? "is-wall" : now.bump && i === now.at ? "is-ng" : "",
          content: i === now.at ? <Bot dir={now.dir} /> : p.stars.includes(i) && !got.includes(i) ? <Star /> : null,
        })}
      />
      {/* めいれいの欄：一番多い 12個（2段）が入る高さをいつも取る。並べても大きさは変わらない */}
      <div className="kit-panel" style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", alignContent: "flex-start", gap: 3, minHeight: 79, width: "min(100cqw, 340px)" }}>
        {cmds.length === 0 && <span className="kit-sub" style={{ padding: "2px 0" }}>めいれいを並べてね</span>}
        {cmds.map((c, i) => (
          <span key={i} className="kit-sub" style={{ padding: "2px 6px", borderRadius: 6, background: running && step !== null && i === step - 1 ? "#f2c230" : "#eee", fontWeight: 700 }}>
            {NAMES[c]}
          </span>
        ))}
      </div>
      <div className="kit-row" style={{ gap: 4 }}>
        {(["L", "F", "R"] as Cmd[]).map((c) => (
          <button key={c} type="button" className="kit-btn" disabled={running || cmds.length >= MAX_CMDS} onClick={() => setCmds([...cmds, c])}>
            {NAMES[c]}
          </button>
        ))}
        <button type="button" className="kit-btn" disabled={running || !cmds.length} onClick={() => setCmds(cmds.slice(0, -1))}>
          消す
        </button>
      </div>
      <button type="button" className="kit-btn is-primary" disabled={running || !cmds.length} onClick={() => setStep(0)}>
        じっこう
      </button>
    </>
  );
}

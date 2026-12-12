import { useMemo, useState } from "react";
import type { ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { codeOf, COLOR_NAMES, COLORS, judge, MAX_TRIES, PEGS } from "./rules";

function Peg({ c, size = 26 }: { c: number | null; size?: number }) {
  return <span style={{ display: "inline-block", width: size, height: size, borderRadius: "50%", background: c === null ? "#e6e2d4" : `var(--gloss), ${COLORS[c]}`, border: "2px solid #26324f", boxShadow: c === null ? "inset 0 2px 3px rgba(0, 0, 0, 0.2)" : "none" }} />;
}

export function Play({ seed, onDone }: ChallengePlayProps) {
  const code = useMemo(() => codeOf(seed), [seed]);
  const [rows, setRows] = useState<{ guess: number[]; exact: number; color: number }[]>([]);
  const [cur, setCur] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const submit = () => {
    const r = { guess: cur, ...judge(code, cur) };
    const next = [...rows, r];
    setRows(next);
    setCur([]);
    if (r.exact === PEGS) {
      setDone(true);
      setTimeout(() => onDone(next.length), 1200);
    } else if (next.length >= MAX_TRIES) {
      setDone(true);
      setTimeout(() => onDone(MAX_TRIES + 2), 1200);
    }
  };
  return (
    <>
      <p className="kit-sub">
        {rows.length} / {MAX_TRIES} 回
      </p>
      {/* 出した記録の欄は、はじめから同じ高さ（記録が増えても大きくならない。入りきらない分は中でスクロール） */}
      <div className="kit-panel" style={{ display: "grid", alignContent: "start", gap: 3, height: "44cqh", overflowY: "auto", minWidth: 230 }}>
        {rows.length === 0 && <p className="kit-sub">まだ出していません</p>}
        {rows.map((r, k) => (
          <div key={k} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span className="kit-sub" style={{ width: "1.6em" }}>{k + 1}</span>
            {r.guess.map((c, j) => <Peg key={j} c={c} size={22} />)}
            <span style={{ marginLeft: 8, fontWeight: 700, letterSpacing: 1 }}>
              {"●".repeat(r.exact)}
              {"○".repeat(r.color)}
              {r.exact + r.color === 0 ? "なし" : ""}
            </span>
          </div>
        ))}
      </div>
      {done ? (
        <div className="kit-row">
          <span className="kit-lead">{rows[rows.length - 1]?.exact === PEGS ? "当たり！" : "答え"}</span>
          {code.map((c, j) => <Peg key={j} c={c} />)}
        </div>
      ) : (
        <>
          <div className="kit-row" style={{ gap: 6 }}>
            {Array.from({ length: PEGS }, (_, j) => (
              <button key={j} type="button" className="kit-btn" style={{ padding: 4, minWidth: 0 }} onClick={() => setCur(cur.filter((_x, k) => k !== j))} aria-label="とりけす">
                <Peg c={cur[j] ?? null} size={32} />
              </button>
            ))}
          </div>
          <div className="kit-row" style={{ gap: 4 }}>
            {COLORS.map((_c, k) => (
              <button key={k} type="button" className="kit-btn" style={{ padding: 4, minWidth: 0 }} disabled={cur.includes(k) || cur.length >= PEGS} onClick={() => setCur([...cur, k])} aria-label={COLOR_NAMES[k]}>
                <Peg c={k} size={30} />
              </button>
            ))}
          </div>
          <button type="button" className="kit-btn is-primary" disabled={cur.length < PEGS} onClick={submit}>
            これ！
          </button>
        </>
      )}
    </>
  );
}

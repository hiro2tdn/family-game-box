import { useMemo, useState } from "react";
import type { ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { answerOf, DIGITS, judge, MAX_TRIES } from "./rules";
import "./style.css";

/** 数字の札（null は空き） */
function Tile({ n, small }: { n: number | null; small?: boolean }) {
  return <span className={"hb-tile" + (small ? " is-small" : "") + (n === null ? " is-empty" : "")}>{n ?? ""}</span>;
}

export function Play({ seed, onDone }: ChallengePlayProps) {
  const answer = useMemo(() => answerOf(seed), [seed]);
  const [rows, setRows] = useState<{ guess: number[]; hit: number; blow: number }[]>([]);
  const [cur, setCur] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const submit = () => {
    const r = { guess: cur, ...judge(answer, cur) };
    const next = [...rows, r];
    setRows(next);
    setCur([]);
    if (r.hit === DIGITS) {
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
      <div className="kit-panel hb-log">
        {rows.length === 0 && <p className="kit-sub">まだ出していません</p>}
        {rows.map((r, k) => (
          <div key={k} className="hb-row">
            <span className="kit-sub hb-no">{k + 1}</span>
            {r.guess.map((n, j) => (
              <Tile key={j} n={n} small />
            ))}
            <span className="hb-result">
              {r.hit}ヒット {r.blow}ブロー
            </span>
          </div>
        ))}
      </div>
      {done ? (
        <div className="kit-row">
          <span className="kit-lead">{rows[rows.length - 1]?.hit === DIGITS ? "当たり！" : "答え"}</span>
          {answer.map((n, j) => (
            <Tile key={j} n={n} />
          ))}
        </div>
      ) : (
        <>
          <div className="kit-row" style={{ gap: 6 }}>
            {Array.from({ length: DIGITS }, (_, j) => (
              <button key={j} type="button" className="kit-btn hb-slot" onClick={() => setCur(cur.filter((_x, k) => k !== j))} aria-label="とりけす">
                <Tile n={cur[j] ?? null} />
              </button>
            ))}
          </div>
          <div className="hb-keys">
            {Array.from({ length: 10 }, (_, n) => (
              <button key={n} type="button" className="kit-btn hb-key" disabled={cur.includes(n) || cur.length >= DIGITS} onClick={() => setCur([...cur, n])}>
                {n}
              </button>
            ))}
          </div>
          <button type="button" className="kit-btn is-primary" disabled={cur.length < DIGITS} onClick={submit}>
            これ！
          </button>
        </>
      )}
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { useClock, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { GOOD, GREAT, notesOf } from "./rules";

const H = 140;
const LINE = 118;
/** 音ぷが線に来るまでに見えている時間 */
const LEAD = 1.6;

export function Play({ seed, onDone }: ChallengePlayProps) {
  const notes = useMemo(() => notesOf(seed), [seed]);
  const t = useClock();
  const judged = useRef(new Map<number, number>());
  const [flash, setFlash] = useState<{ text: string; at: number } | null>(null);
  const sent = useRef(false);
  const score = [...judged.current.values()].reduce((a, b) => a + b, 0);
  // 通りすぎた音ぷは0点
  notes.forEach((n, i) => {
    if (!judged.current.has(i) && t > n + GOOD) judged.current.set(i, 0);
  });
  useEffect(() => {
    if (!sent.current && t > notes[notes.length - 1] + 1) {
      sent.current = true;
      onDone(score);
    }
  });
  const tap = () => {
    const i = notes.findIndex((n, k) => !judged.current.has(k) && Math.abs(n - t) <= GOOD);
    if (i < 0) return setFlash({ text: "", at: t });
    const d = Math.abs(notes[i] - t);
    const p = d <= GREAT ? 2 : 1;
    judged.current.set(i, p);
    setFlash({ text: p === 2 ? "ぴったり！" : "おしい", at: t });
  };
  return (
    <>
      <p className="kit-sub">{score} 点</p>
      <svg viewBox={`0 0 60 ${H}`} style={{ height: "54cqh", background: "#26324f", borderRadius: 12 }} aria-hidden="true">
        <rect x="0" y={LINE - 1} width="60" height="2" fill="#f2c230" />
        {notes.map((n, i) => {
          const y = LINE - ((n - t) / LEAD) * LINE;
          if (y < -10 || y > H + 10 || judged.current.get(i)) return null;
          return (
            <g key={i} transform={`translate(30 ${y})`}>
              <ellipse rx="7" ry="5" fill="#fff" />
              <path d="M6 0 V-16" stroke="#fff" strokeWidth="2" />
            </g>
          );
        })}
        {flash && t - flash.at < 0.4 && (
          <text x="30" y={LINE - 10} textAnchor="middle" fontSize="7" fontWeight="700" fill="#f2c230">
            {flash.text}
          </text>
        )}
      </svg>
      <button type="button" className="kit-btn is-primary is-big" style={{ width: "min(80cqw, 300px)", height: "14cqh" }} onPointerDown={tap}>
        タップ
      </button>
    </>
  );
}

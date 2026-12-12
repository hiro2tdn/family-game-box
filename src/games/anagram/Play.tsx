import { useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { questionsOf, TIME } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const qs = useMemo(() => questionsOf(seed), [seed]);
  const [i, setI] = useState(0);
  const [used, setUsed] = useState<number[]>([]);
  const [miss, setMiss] = useState(false);
  const score = useRef(0);
  const left = useTimeLimit(TIME, () => onDone(score.current));
  const q = qs[i % qs.length];
  const typed = used.map((k) => q.letters[k]).join("");
  const tap = (k: number) => {
    const next = [...used, k];
    const t = next.map((x) => q.letters[x]).join("");
    if (!q.word.startsWith(t)) {
      setMiss(true);
      setUsed([]);
      return;
    }
    setMiss(false);
    if (t === q.word) {
      score.current++;
      setUsed([]);
      setI(i + 1);
    } else setUsed(next);
  };
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">
        {score.current} こ　ヒント：{q.kind}
      </p>
      <div className="quiz-prompt" style={{ fontSize: "2rem", letterSpacing: "0.2em", color: miss ? "var(--alert)" : undefined }}>
        {[...q.word].map((_c, k) => (
          <span key={k} style={{ display: "inline-block", minWidth: "1.4em", borderBottom: "3px solid #26324f" }}>
            {typed[k] ?? " "}
          </span>
        ))}
      </div>
      <div className="quiz-choices">
        {q.letters.map((c, k) => (
          <button key={`${i}-${k}`} type="button" className="kit-btn quiz-choice" style={{ width: "min(76px, (100cqw - 32px) / 5)", minWidth: 0, minHeight: 72, fontSize: "1.9rem" /* 5文字でも1段に並ぶ */ }} disabled={used.includes(k) || left <= 0} onClick={() => tap(k)}>
            {c}
          </button>
        ))}
      </div>
      <p className="kit-sub">{miss ? "違うみたい。最初からやりなおし" : " "}</p>
    </>
  );
}

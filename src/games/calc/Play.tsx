import { useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { quizzesOf, TIME } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const quizzes = useMemo(() => quizzesOf(seed), [seed]);
  const [i, setI] = useState(0);
  const [flash, setFlash] = useState<"ok" | "ng" | null>(null);
  const score = useRef(0);
  const left = useTimeLimit(TIME, () => onDone(score.current));
  const q = quizzes[i % quizzes.length];
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">{score.current} 点</p>
      <p className={"kit-big" + (flash ? ` calc-${flash}` : "")} style={{ color: flash === "ng" ? "var(--alert)" : undefined }}>
        {q.text} ＝ ？
      </p>
      <div className="kit-row">
        {q.choices.map((c) => (
          <button
            key={c}
            type="button"
            className="kit-btn is-big"
            style={{ width: "min(100px, 30cqw)", paddingInline: 0 }} // 答えの桁が変わっても、ボタンの大きさは同じ
            disabled={left <= 0}
            onClick={() => {
              const ok = c === q.answer;
              score.current += ok ? 1 : -1;
              setFlash(ok ? "ok" : "ng");
              setI(i + 1);
            }}
          >
            {c}
          </button>
        ))}
      </div>
    </>
  );
}

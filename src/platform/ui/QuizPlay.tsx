import { useMemo, useRef, useState, type ReactNode } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "./ChallengeBoard";

/**
 * 「制限時間の中で、問題にどんどん答える」チャレンジの中身（Play）を作る。
 * 問題はシードで決まる（rules.ts の questionsOf。みんな同じ）。正解は＋1、間違いは penalty 点へる。
 * 画面は view で決める：問題の見出し（prompt）と、選ぶもの（choices）。
 */
export interface QuizChoice {
  key: string | number;
  label: ReactNode;
  /** 正解か */
  ok: boolean;
}
export interface QuizView {
  prompt: ReactNode;
  choices: QuizChoice[];
  /** 選ぶものを並べる列の数（なしなら横に並べて折り返す） */
  columns?: number;
  /**
   * 問題によって列の数が変わるときの、一番多い列の数（任意）。
   * あれば、ボタンの大きさをいつもこの列の数のときと同じにする（問題が進んでも、ボタンの大きさは変わらない）
   */
  maxColumns?: number;
}

/** 列の数ごとの並べ方。maxColumns があれば、1列の幅を一番多いときに合わせて決める */
function gridStyle(v: QuizView): React.CSSProperties | undefined {
  if (!v.columns) return undefined;
  if (!v.maxColumns) return { gridTemplateColumns: `repeat(${v.columns}, 1fr)` };
  const gaps = (v.maxColumns - 1) * 8; // .quiz-choices の gap
  return { gridTemplateColumns: `repeat(${v.columns}, calc((min(92cqw, 60cqh) - ${gaps}px) / ${v.maxColumns}))`, justifyContent: "center" };
}
export function quizPlay<Q>(opts: { time: number; questionsOf: (seed: number) => Q[]; view: (q: Q, index: number) => QuizView; penalty?: number }) {
  const penalty = opts.penalty ?? 1;
  return function QuizPlay({ seed, onDone }: ChallengePlayProps) {
    const qs = useMemo(() => opts.questionsOf(seed), [seed]);
    const [i, setI] = useState(0);
    const [miss, setMiss] = useState(false);
    const score = useRef(0);
    const left = useTimeLimit(opts.time, () => onDone(score.current));
    const v = opts.view(qs[i % qs.length], i);
    return (
      <>
        <TimeBar left={left} total={opts.time} />
        <p className="kit-sub">{score.current} 点</p>
        <div className={"quiz-prompt" + (miss ? " is-miss" : "")}>{v.prompt}</div>
        <div className={v.columns ? "quiz-choices is-grid" : "quiz-choices"} style={gridStyle(v)}>
          {v.choices.map((c) => (
            <button
              key={c.key}
              type="button"
              className="kit-btn quiz-choice"
              disabled={left <= 0}
              onClick={() => {
                score.current += c.ok ? 1 : -penalty;
                setMiss(!c.ok);
                setI(i + 1);
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      </>
    );
  };
}

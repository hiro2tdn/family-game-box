import { useState } from "react";
import { raceGame, type RaceEventProps } from "../../platform/ui/RaceBoard";
import { questionOf, rules } from "./rules";

function Event({ seed, event, canAnswer, onAnswer, reveal }: RaceEventProps) {
  const q = questionOf(seed, event);
  const [used, setUsed] = useState<{ event: number; keys: number[] }>({ event, keys: [] });
  const [missAt, setMiss] = useState(-1);
  const miss = missAt === event;
  const keys = used.event === event ? used.keys : [];
  const typed = reveal ? q.word : keys.map((k) => q.letters[k]).join("");
  const tap = (k: number) => {
    const next = [...keys, k];
    const t = next.map((x) => q.letters[x]).join("");
    if (!q.word.startsWith(t)) {
      setMiss(event);
      setUsed({ event, keys: [] });
      return;
    }
    setMiss(-1);
    setUsed({ event, keys: next });
    if (t === q.word) onAnswer(0);
  };
  return (
    <>
      <p className="kit-sub">ヒント：{q.kind}</p>
      <div className="quiz-prompt" style={{ fontSize: "2rem", letterSpacing: "0.2em", color: miss && !reveal ? "var(--alert)" : undefined }}>
        {[...q.word].map((_c, k) => (
          <span key={k} style={{ display: "inline-block", minWidth: "1.4em", borderBottom: "3px solid #26324f" }}>
            {typed[k] ?? " "}
          </span>
        ))}
      </div>
      <div className="quiz-choices">
        {q.letters.map((c, k) => (
          <button
            key={`${event}-${k}`}
            type="button"
            className="kit-btn quiz-choice"
            style={{ width: "min(76px, (100cqw - 32px) / 5)", minWidth: 0, minHeight: 72, fontSize: "1.9rem" /* 5文字でも1段に並ぶ */ }}
            disabled={!canAnswer || keys.includes(k)}
            onClick={() => tap(k)}
          >
            {c}
          </button>
        ))}
      </div>
      <p className="kit-sub">{miss && canAnswer ? "違うみたい。最初からやりなおし" : " "}</p>
    </>
  );
}
export const anagram = raceGame(rules, Event, "先に並べた人の勝ち！");

import { useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { cardsOf, COLORS, TIME } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const cards = useMemo(() => cardsOf(seed), [seed]);
  const [i, setI] = useState(0);
  const [miss, setMiss] = useState(false);
  const score = useRef(0);
  const left = useTimeLimit(TIME, () => onDone(score.current));
  const c = cards[i % cards.length];
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">{score.current} 点{miss ? "（ざんねん）" : ""}</p>
      <p className="kit-big" style={{ color: COLORS[c.ink].css, fontSize: "clamp(3.4rem, min(24cqw, 14cqh), 5rem)" }} aria-label={`${COLORS[c.word].name}という言葉`}>
        {COLORS[c.word].name}
      </p>
      <p className="kit-sub">文字の色は？</p>
      <div className="rd-choices" style={{ gridTemplateColumns: "1fr 1fr" }}>
        {COLORS.map((col, k) => (
          <button
            key={k}
            type="button"
            className="kit-btn is-big"
            style={{ background: col.css, color: "#fff", minHeight: "clamp(60px, 15cqh, 96px)", fontSize: "1.6rem" }}
            disabled={left <= 0}
            onClick={() => {
              const ok = k === c.ink;
              score.current += ok ? 1 : -1;
              setMiss(!ok);
              setI(i + 1);
            }}
          >
            {col.name}
          </button>
        ))}
      </div>
    </>
  );
}

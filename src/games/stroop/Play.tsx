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
      <p className="kit-big" style={{ color: COLORS[c.ink].css, fontSize: "3.4rem" }} aria-label={`${COLORS[c.word].name}ということば`}>
        {COLORS[c.word].name}
      </p>
      <p className="kit-sub">文字の色は？</p>
      <div className="rd-choices" style={{ gridTemplateColumns: "1fr 1fr" }}>
        {COLORS.map((col, k) => (
          <button
            key={k}
            type="button"
            className="kit-btn is-big"
            style={{ background: col.css, color: "#fff" }}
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

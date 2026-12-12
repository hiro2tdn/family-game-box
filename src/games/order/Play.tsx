import { useMemo, useState } from "react";
import { useClock, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { COUNT, numbersOf } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const nums = useMemo(() => numbersOf(seed), [seed]);
  const [next, setNext] = useState(1);
  const [miss, setMiss] = useState<number | null>(null);
  const t = useClock(next <= COUNT);
  return (
    <>
      <p className="kit-big">{t.toFixed(1)}<small style={{ fontSize: "1rem" }}>秒</small></p>
      <p className="kit-lead">次は <strong>{Math.min(next, COUNT)}</strong></p>
      <div className="kit-grid kit-tiles" style={{ "--cols": 4, "--rows": 4, "--fit": "66cqh" } as React.CSSProperties}>
        {nums.map((n) => (
          <button
            key={n}
            type="button"
            className={"kit-cell" + (n < next ? " is-dark" : "") + (miss === n ? " is-last" : "")}
            onPointerDown={() => {
              if (n !== next) {
                setMiss(n);
                return;
              }
              setMiss(null);
              setNext(n + 1);
              if (n === COUNT) onDone(t);
            }}
          >
            {n < next ? "" : n}
          </button>
        ))}
      </div>
    </>
  );
}

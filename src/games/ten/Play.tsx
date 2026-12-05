import { useEffect, useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { GridBoard } from "../../platform/ui/GridBoard";
import { CELLS, streamOf, TIME } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const stream = useMemo(() => streamOf(seed), [seed]);
  const [cells, setCells] = useState(() => stream.slice(0, CELLS));
  const next = useRef(CELLS);
  const [first, setFirst] = useState<number | null>(null);
  const [miss, setMiss] = useState(false);
  const score = useRef(0);
  const left = useTimeLimit(TIME, () => onDone(score.current));
  // 10になる組が1つもないときは、ならびを入れかえる
  const anyPair = cells.some((a, i) => cells.some((b, j) => i < j && a + b === 10));
  useEffect(() => {
    if (anyPair) return;
    const n = next.current;
    next.current += CELLS;
    setCells(stream.slice(n % 300, (n % 300) + CELLS));
  }, [anyPair, stream]);
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub" style={{ color: miss ? "var(--alert)" : undefined }}>
        {score.current} こ{miss ? "　10にならないよ" : ""}
      </p>
      <GridBoard
        cols={3}
        rows={4}
        fit="58cqh"
        cell={(i) => ({ can: left > 0, className: i === first ? "is-last" : "", content: cells[i], label: String(cells[i]) })}
        onCell={(i) => {
          if (first === null) return setFirst(i);
          if (first === i) return setFirst(null);
          if (cells[first] + cells[i] === 10) {
            score.current++;
            setMiss(false);
            const c = cells.slice();
            c[first] = stream[next.current++ % stream.length];
            c[i] = stream[next.current++ % stream.length];
            setCells(c);
          } else {
            score.current--;
            setMiss(true);
          }
          setFirst(null);
        }}
      />
    </>
  );
}

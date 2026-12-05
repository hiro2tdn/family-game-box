import { useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { GridBoard } from "../../platform/ui/GridBoard";
import { puzzleOf, SIZE, TIME } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const pz = useMemo(() => puzzleOf(seed), [seed]);
  const [found, setFound] = useState<string[]>([]);
  const [first, setFirst] = useState<number | null>(null);
  const sent = useRef(false);
  const finish = (v: number) => {
    if (!sent.current) {
      sent.current = true;
      onDone(v);
    }
  };
  const left = useTimeLimit(TIME, () => finish(found.length));
  const foundCells = new Set(pz.words.filter((w) => found.includes(w.word)).flatMap((w) => w.cells));
  const tap = (i: number) => {
    if (first === null) return setFirst(i);
    const hit = pz.words.find((w) => !found.includes(w.word) && w.cells[0] === first && w.cells[w.cells.length - 1] === i);
    setFirst(null);
    if (!hit) return;
    const next = [...found, hit.word];
    setFound(next);
    if (next.length === pz.words.length) finish(next.length + Math.floor(left / 10));
  };
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <div className="kit-row" style={{ gap: 6 }}>
        {pz.words.map((w) => (
          <span key={w.word} className="kit-sub" style={{ textDecoration: found.includes(w.word) ? "line-through" : undefined, fontWeight: 700 }}>
            {w.word}
          </span>
        ))}
      </div>
      <GridBoard
        cols={SIZE}
        rows={SIZE}
        fit="62cqh"
        cell={(i) => ({
          can: left > 0,
          className: i === first ? "is-last" : foundCells.has(i) ? "is-ok" : "",
          content: pz.grid[i],
          label: pz.grid[i],
        })}
        onCell={tap}
      />
      <p className="kit-sub">{first === null ? "さいしょの文字をタッチ" : "さいごの文字をタッチ"}</p>
    </>
  );
}

import { useMemo, useRef, useState } from "react";
import { neighborsOf } from "../../platform/kit/grid";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { GridBoard } from "../../platform/ui/GridBoard";
import { G, puzzleOf, solved, TIME } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const start = useMemo(() => puzzleOf(seed), [seed]);
  const [b, setB] = useState(start);
  const [moves, setMoves] = useState(0);
  const sent = useRef(false);
  const finish = (v: number) => {
    if (!sent.current) {
      sent.current = true;
      onDone(v);
    }
  };
  const done = solved(b);
  const left = useTimeLimit(TIME, () => finish(TIME + 30), !done);
  const hole = b.indexOf(0);
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">{done ? "できた！" : `動かした回数 ${moves}`}</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="56cqh"
        className="kit-tiles"
        cell={(i) => ({
          can: !done && neighborsOf(G, i).includes(hole),
          className: b[i] === 0 ? "is-hole" : done ? "is-ok" : "",
          content: b[i] || "",
          label: b[i] ? String(b[i]) : "あき",
        })}
        onCell={(i) => {
          const next = b.slice();
          [next[i], next[hole]] = [next[hole], next[i]];
          setB(next);
          setMoves(moves + 1);
          if (solved(next)) setTimeout(() => finish(Math.round((TIME - left) * 10) / 10), 600);
        }}
      />
    </>
  );
}

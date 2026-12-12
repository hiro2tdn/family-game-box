import { useMemo, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { GridBoard } from "../../platform/ui/GridBoard";
import { G, press, puzzlesOf, TIME } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const puzzles = useMemo(() => puzzlesOf(seed), [seed]);
  const [k, setK] = useState(0);
  const [lights, setLights] = useState(puzzles[0]);
  const [taps, setTaps] = useState(0);
  const left = useTimeLimit(TIME, () => onDone(k));
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">
        といた数 {k}　押した回数 {taps}
      </p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="58cqh"
        className="lights-board"
        cell={(i) => ({
          can: left > 0,
          content: <span style={{ width: "70%", height: "70%", borderRadius: "50%", background: lights[i] ? "radial-gradient(circle at 38% 32%, #fff6c8 0, #f2c230 45%, #d9a20f)" : "var(--gloss), #5b6787", boxShadow: lights[i] ? "0 0 14px #f2c230" : "inset 0 2px 4px rgba(0, 0, 0, 0.35)" }} />,
          label: lights[i] ? "ついている" : "消えている",
        })}
        onCell={(i) => {
          const next = press(lights, i);
          setTaps(taps + 1);
          if (next.every((x) => !x)) {
            const n = k + 1;
            setK(n);
            setTaps(0);
            setLights(puzzles[n % puzzles.length]);
          } else setLights(next);
        }}
      />
      <button type="button" className="kit-btn" onClick={() => { setLights(puzzles[k % puzzles.length]); setTaps(0); }}>
        最初からやりなおす
      </button>
    </>
  );
}

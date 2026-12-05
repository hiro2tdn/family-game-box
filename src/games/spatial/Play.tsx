import { useEffect, useMemo, useRef, useState } from "react";
import type { ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { GridBoard } from "../../platform/ui/GridBoard";
import { PICTURES, PictureArt } from "../../platform/ui/Pictures";
import { STAGES, stagesOf } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const stages = useMemo(() => stagesOf(seed), [seed]);
  const [s, setS] = useState(0);
  const [phase, setPhase] = useState<"look" | "ask" | "show">("look");
  const [q, setQ] = useState(0);
  const [tapped, setTapped] = useState<number | null>(null);
  const hits = useRef(0);
  const st = stages[Math.min(s, STAGES - 1)];
  useEffect(() => {
    if (phase === "look") {
      const t = setTimeout(() => setPhase("ask"), st.ms);
      return () => clearTimeout(t);
    }
    if (phase === "show") {
      const t = setTimeout(() => {
        setTapped(null);
        if (q + 1 < st.asks.length) {
          setQ(q + 1);
          setPhase("ask");
        } else if (s + 1 >= STAGES) onDone(hits.current);
        else {
          setS(s + 1);
          setQ(0);
          setPhase("look");
        }
      }, 900);
      return () => clearTimeout(t);
    }
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = st.asks[q];
  return (
    <>
      <p className="kit-sub">
        {s + 1} / {STAGES}　当たり {hits.current}
      </p>
      <p className="kit-lead" style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 44 }}>
        {phase === "look" ? (
          "おぼえてね"
        ) : (
          <>
            <PictureArt pic={PICTURES[st.cells[ask]]} size={40} /> は どこ？
          </>
        )}
      </p>
      <GridBoard
        cols={st.size}
        rows={st.size}
        fit="60cqh"
        cell={(i) => {
          const visible = phase === "look" || (phase === "show" && (i === ask || i === tapped));
          return {
            can: phase === "ask",
            className: phase === "show" && i === tapped ? (i === ask ? "is-ok" : "is-ng") : "",
            content: visible && st.cells[i] >= 0 ? <PictureArt pic={PICTURES[st.cells[i]]} size={44} /> : null,
            label: `マス ${i + 1}`,
          };
        }}
        onCell={(i) => {
          setTapped(i);
          if (i === ask) hits.current++;
          setPhase("show");
        }}
      />
    </>
  );
}

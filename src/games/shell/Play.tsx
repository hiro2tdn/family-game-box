import { useEffect, useMemo, useRef, useState } from "react";
import type { ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { CUPS, finalSpot, GAMES, gamesOf } from "./rules";

type Phase = "show" | "mix" | "pick" | "open";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const games = useMemo(() => gamesOf(seed), [seed]);
  const [g, setG] = useState(0);
  const [phase, setPhase] = useState<Phase>("show");
  /** カップごとの場所（カップ k は、いま spot[k] にある） */
  const [spot, setSpot] = useState(() => Array.from({ length: CUPS }, (_, k) => k));
  const [picked, setPicked] = useState<number | null>(null);
  const hits = useRef(0);
  const game = games[Math.min(g, GAMES - 1)];
  useEffect(() => {
    if (phase === "show") {
      setSpot(Array.from({ length: CUPS }, (_, k) => k));
      const t = setTimeout(() => setPhase("mix"), 1300);
      return () => clearTimeout(t);
    }
    if (phase === "mix") {
      let k = 0;
      const id = setInterval(() => {
        if (k >= game.swaps.length) {
          clearInterval(id);
          setPhase("pick");
          return;
        }
        const [a, b] = game.swaps[k++];
        setSpot((s) => s.map((x) => (x === a ? b : x === b ? a : x)));
      }, game.ms);
      return () => clearInterval(id);
    }
    if (phase === "open") {
      const t = setTimeout(() => {
        if (g + 1 >= GAMES) onDone(hits.current);
        else {
          setG(g + 1);
          setPicked(null);
          setPhase("show");
        }
      }, 1400);
      return () => clearTimeout(t);
    }
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const ballSpot = finalSpot(game);
  const ballCup = phase === "show" ? game.ball : spot.indexOf(ballSpot);
  const pick = (cup: number) => {
    if (phase !== "pick") return;
    setPicked(cup);
    if (spot[cup] === ballSpot) hits.current++;
    setPhase("open");
  };
  const W = 100;
  const x = (s: number) => 18 + s * 32;
  return (
    <>
      <p className="kit-sub">
        {g + 1} / {GAMES} 回め　当たり {hits.current}
      </p>
      <p className="kit-lead">{phase === "show" ? "ボールはここ！" : phase === "mix" ? "まぜています…" : phase === "pick" ? "どのカップ？" : picked !== null && spot[picked] === ballSpot ? "当たり！" : "ざんねん"}</p>
      <svg viewBox={`0 0 ${W} 60`} style={{ width: "92cqw", maxHeight: "50cqh" }}>
        <rect x="0" y="48" width={W} height="6" rx="3" fill="#c99a55" />
        {(phase === "show" || phase === "open") && <circle cx={x(phase === "show" ? game.ball : ballSpot)} cy="44" r="4" fill="#d4463c" />}
        {Array.from({ length: CUPS }, (_, k) => {
          const lifted = (phase === "show" && k === ballCup) || (phase === "open" && (k === picked || spot[k] === ballSpot));
          return (
            <g
              key={k}
              style={{ transform: `translate(${x(spot[k])}px, ${lifted ? -14 : 0}px)`, transition: `transform ${phase === "mix" ? game.ms * 0.9 : 300}ms ease-in-out`, cursor: phase === "pick" ? "pointer" : undefined }}
              onClick={() => pick(k)}
              role="button"
              aria-label={`カップ ${spot[k] + 1}`}
            >
              <path d="M-11 48 L-8 22 Q0 18 8 22 L11 48z" fill={k === picked ? "#ec9a22" : "#3f7fc8"} stroke="#26324f" strokeWidth="1.2" />
              <ellipse cx="0" cy="22" rx="8" ry="2" fill="#2b5e99" />
            </g>
          );
        })}
      </svg>
    </>
  );
}

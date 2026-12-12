import { useEffect, useMemo, useRef, useState } from "react";
import type { ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { PICTURES } from "../../platform/ui/Pictures";
import { CARDS, GAMES, gamesOf } from "./rules";
import "./style.css";

type Phase = "show" | "mix" | "pick" | "open";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const games = useMemo(() => gamesOf(seed), [seed]);
  const [g, setG] = useState(0);
  const [phase, setPhase] = useState<Phase>("show");
  /** カードごとの場所（カード k は、いま spot[k] にある） */
  const [spot, setSpot] = useState(() => Array.from({ length: CARDS }, (_, k) => k));
  const [picked, setPicked] = useState<number | null>(null);
  const hits = useRef(0);
  const game = games[Math.min(g, GAMES - 1)];
  useEffect(() => {
    if (phase === "show") {
      setSpot(Array.from({ length: CARDS }, (_, k) => k));
      const t = setTimeout(() => setPhase("mix"), 1800);
      return () => clearTimeout(t);
    }
    if (phase === "mix") {
      let k = 0;
      // 裏返るのを見せてから、まぜ始める
      const start = setTimeout(() => {
        const id = setInterval(() => {
          if (k >= game.swaps.length) {
            clearInterval(id);
            setPhase("pick");
            return;
          }
          const [a, b] = game.swaps[k++];
          setSpot((s) => s.map((x) => (x === a ? b : x === b ? a : x)));
        }, game.ms);
        cleanup.current = () => clearInterval(id);
      }, 500);
      const cleanup = { current: () => {} };
      return () => {
        clearTimeout(start);
        cleanup.current();
      };
    }
    if (phase === "open") {
      const t = setTimeout(() => {
        if (g + 1 >= GAMES) onDone(hits.current);
        else {
          setG(g + 1);
          setPicked(null);
          setPhase("show");
        }
      }, 1600);
      return () => clearTimeout(t);
    }
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const targetName = PICTURES[game.pics[game.target]].name;
  const correct = picked !== null && picked === game.target;
  const pick = (card: number) => {
    if (phase !== "pick") return;
    setPicked(card);
    if (card === game.target) hits.current++;
    setPhase("open");
  };
  const W = 100;
  const x = (s: number) => 17 + s * 33;
  const faceUp = () => phase === "show" || phase === "open";
  // 答えのあとの印：当てるカードは緑、まちがって選んだカードは赤
  const mark = (k: number) => (phase !== "open" ? null : k === game.target ? "#3a9a5c" : k === picked ? "#d4463c" : null);
  return (
    <>
      <p className="kit-sub">
        {g + 1} / {GAMES} 回め　当たり {hits.current}
      </p>
      <p className="kit-lead sh-ask">
        {phase === "show" ? "絵を覚えてね" : phase === "mix" ? "まぜています…" : phase === "pick" ? <><strong>{targetName}</strong>はどれ？</> : correct ? "当たり！" : `ざんねん（${targetName}は緑のカード）`}
      </p>
      <svg viewBox={`0 0 ${W} 58`} style={{ width: "96cqw", maxHeight: "55cqh" }}>
        {Array.from({ length: CARDS }, (_, k) => {
          const pic = PICTURES[game.pics[k]];
          const m = mark(k);
          return (
            <g
              key={k}
              className="sh-card"
              style={{ transform: `translate(${x(spot[k])}px, ${phase === "open" && m ? -3 : 0}px)`, transition: `transform ${phase === "mix" ? game.ms * 0.9 : 300}ms ease-in-out`, cursor: phase === "pick" ? "pointer" : undefined }}
              onClick={() => pick(k)}
              role="button"
              aria-label={faceUp() ? pic.name : `カード ${spot[k] + 1}`}
            >
              <rect x="-15" y="6" width="30" height="46" rx="3.5" fill={faceUp() ? "#fffdf6" : "#3f7fc8"} stroke={m ?? "#26324f"} strokeWidth={m ? 2.2 : 1.2} />
              {faceUp() ? (
                <g transform="translate(-13 16) scale(0.26)">{pic.art}</g>
              ) : (
                <path d="M-11 11 h22 v36 h-22z M0 19 L7 29 L0 39 L-7 29z" fill="none" stroke="#cfe2f7" strokeWidth="1.2" />
              )}
            </g>
          );
        })}
      </svg>
    </>
  );
}

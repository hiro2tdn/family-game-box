import { useEffect, useMemo, useRef, useState } from "react";
import type { ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { EARLY, TRIES, waitsOf } from "./rules";
import "./style.css";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const waits = useMemo(() => waitsOf(seed), [seed]);
  const [k, setK] = useState(0);
  const [phase, setPhase] = useState<"wait" | "now" | "show">("wait");
  const [times, setTimes] = useState<number[]>([]);
  const nowAt = useRef(0);
  useEffect(() => {
    if (phase !== "wait" || k >= TRIES) return;
    const t = setTimeout(() => {
      nowAt.current = performance.now();
      setPhase("now");
    }, waits[k] * 1000);
    return () => clearTimeout(t);
  }, [phase, k, waits]);
  const record = (v: number) => {
    const next = [...times, v];
    setTimes(next);
    setPhase("show");
    setTimeout(() => {
      if (next.length >= TRIES) onDone(next.reduce((a, b) => a + b, 0) / TRIES);
      else {
        setK(k + 1);
        setPhase("wait");
      }
    }, 1100);
  };
  const press = () => {
    if (phase === "wait") record(EARLY);
    else if (phase === "now") record((performance.now() - nowAt.current) / 1000);
  };
  const last = times[times.length - 1];
  return (
    <>
      <p className="kit-sub">
        {Math.min(k + 1, TRIES)} / {TRIES} 回め
      </p>
      <button type="button" className={`hy-pad is-${phase}`} onPointerDown={press}>
        {phase === "wait" ? "まって…" : phase === "now" ? "いま！" : last === EARLY ? "はやすぎ！" : `${last.toFixed(3)} びょう`}
      </button>
    </>
  );
}

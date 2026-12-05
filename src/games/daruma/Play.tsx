import { useEffect, useMemo, useRef, useState } from "react";
import { TimeBar, useClock, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { GOAL, scheduleOf, SPEED, TIME, WARN } from "./rules";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const looks = useMemo(() => scheduleOf(seed), [seed]);
  const [held, setHeld] = useState(false);
  const [pos, setPos] = useState(0);
  const [caught, setCaught] = useState(0);
  const [done, setDone] = useState(false);
  const t = useClock(!done);
  const prev = useRef(0);
  const looking = looks.some((l) => t >= l.from && t < l.to);
  const warning = !looking && looks.some((l) => t >= l.from - WARN && t < l.from);
  useEffect(() => {
    const dt = Math.max(0, t - prev.current);
    prev.current = t;
    if (done) return;
    if (t >= TIME) {
      setDone(true);
      onDone(Math.round(pos));
      return;
    }
    if (!held) return;
    if (looking) {
      setPos(0);
      setCaught(t);
      setHeld(false);
      return;
    }
    const next = pos + dt * SPEED;
    if (next >= GOAL) {
      setDone(true);
      setPos(GOAL);
      onDone(GOAL + Math.round((TIME - t) * 5));
    } else setPos(next);
  }, [t, held, looking, pos, done, onDone]);
  return (
    <>
      <TimeBar left={TIME - t} total={TIME} />
      <svg viewBox="0 0 100 70" style={{ width: "min(90cqw, 50cqh * 100 / 70)" }} aria-hidden>
        <rect width="100" height="70" rx="6" fill="#e9f2d8" />
        {/* おに：後ろ向きは背中、ふりむくと顔 */}
        <g transform="translate(50 6)">
          <circle cx="0" cy="10" r="9" fill={looking ? "#f6c9a0" : "#5b3b22"} stroke="#26324f" strokeWidth="1.5" />
          {looking && (
            <>
              <circle cx="-3.5" cy="9" r="1.6" fill="#26324f" />
              <circle cx="3.5" cy="9" r="1.6" fill="#26324f" />
            </>
          )}
          <rect x="-8" y="18" width="16" height="12" rx="4" fill="#d4463c" stroke="#26324f" strokeWidth="1.5" />
        </g>
        <line x1="10" x2="90" y1="40" y2="40" stroke="#3a9a5c" strokeWidth="1" strokeDasharray="2 2" />
        {/* 自分：下から上へ */}
        <circle cx="50" cy={64 - (pos / GOAL) * 24} r="4" fill="#ec9a22" stroke="#26324f" strokeWidth="1.5" />
      </svg>
      <p className="kit-big" style={{ fontSize: "1.6rem", color: looking ? "var(--alert)" : undefined }}>
        {looking ? "見てる！" : warning ? "…ころんだ！" : "だるまさんが…"}
      </p>
      <p className="kit-sub">
        {Math.round(pos)} / {GOAL}
        {caught > 0 && t - caught < 1.5 ? "　見つかった！スタートへ" : ""}
      </p>
      <button
        type="button"
        className={"kit-btn is-big" + (held ? " is-selected" : " is-primary")}
        style={{ touchAction: "none", userSelect: "none" }}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          setHeld(true);
        }}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        disabled={done}
      >
        {held ? "すすんでる…" : "おして すすむ"}
      </button>
    </>
  );
}

import { useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { TIME } from "./rules";
import "./style.css";

export function Play({ onDone }: ChallengePlayProps) {
  const [count, setCount] = useState(0);
  const ref = useRef(0);
  const left = useTimeLimit(TIME, () => onDone(ref.current));
  const over = left <= 0;
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-big" aria-live="off">{count}<small>回</small></p>
      <button
        type="button"
        className="rn-button"
        disabled={over}
        onPointerDown={(e) => {
          e.preventDefault();
          if (over) return;
          ref.current++;
          setCount(ref.current);
        }}
      >
        おす！
      </button>
    </>
  );
}

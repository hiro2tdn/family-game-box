import { useEffect, useState } from "react";
import { useClock, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { TARGET, VISIBLE } from "./rules";
import "./style.css";

export function Play({ onDone }: ChallengePlayProps) {
  const [stopped, setStopped] = useState<number | null>(null);
  const t = useClock(stopped === null);
  const stop = (at: number) => {
    setStopped(at);
    setTimeout(() => onDone(Math.abs(at - TARGET)), 1500);
  };
  // 20秒たったら、止めたことにする
  useEffect(() => {
    if (stopped === null && t > TARGET * 2) stop(t);
  });
  const shown = stopped ?? t;
  return (
    <>
      <div className="sw-face" aria-live="off">
        {stopped !== null || shown < VISIBLE ? shown.toFixed(2) : "？？.？？"}
      </div>
      {stopped !== null ? (
        <p className="kit-lead">
          ずれ <strong>{Math.abs(stopped - TARGET).toFixed(2)}</strong> 秒
        </p>
      ) : (
        <p className="kit-lead">{TARGET}秒ちょうどで、止めてね</p>
      )}
      <button
        type="button"
        className="kit-btn is-primary is-big sw-stop"
        disabled={stopped !== null}
        onPointerDown={() => {
          if (stopped === null) stop(t);
        }}
      >
        止める
      </button>
    </>
  );
}

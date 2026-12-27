import { useEffect, useState } from "react";
import { useClock, type ChallengePlayProps, type ChallengeShotProps } from "../../platform/ui/ChallengeBoard";
import { TARGET, VISIBLE } from "./rules";
import "./style.css";

export function Play({ onDone }: ChallengePlayProps) {
  const [stopped, setStopped] = useState<number | null>(null);
  const t = useClock(stopped === null);
  const stop = (at: number) => {
    setStopped(at);
    setTimeout(() => onDone(Math.abs(at - TARGET), Math.round(at * 100) / 100), 1500);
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

/** 目盛りの幅（ちょうどの前後この秒数まで） */
const SPAN = 2;

/** ラウンドの結果の絵：止めた時間と、ちょうど（10秒）からのずれ（左が早すぎ・右が遅すぎ） */
export function Shot({ shot }: ChallengeShotProps) {
  const at = typeof shot === "number" && Number.isFinite(shot) ? shot : null;
  const x = at === null ? null : 50 + Math.max(-1, Math.min(1, (at - TARGET) / SPAN)) * 42;
  return (
    <svg viewBox="0 0 100 70" aria-label={at === null ? "記録なし" : `${at.toFixed(2)}秒で止めた`}>
      <text x="50" y="24" textAnchor="middle" fontSize="20" fontWeight="800" fill="#26324f" fontFamily="var(--display)">
        {at === null ? "－" : at.toFixed(2)}
      </text>
      <line x1="8" y1="46" x2="92" y2="46" stroke="#26324f" strokeWidth="1.5" />
      {[-2, -1, 0, 1, 2].map((d) => (
        <line key={d} x1={50 + d * 21} y1={d === 0 ? 38 : 42} x2={50 + d * 21} y2={d === 0 ? 54 : 50} stroke={d === 0 ? "#3a9a5c" : "#26324f"} strokeWidth={d === 0 ? 2.5 : 1} />
      ))}
      <text x="8" y="66" fontSize="10.5" fill="#6b6f80">早い</text>
      <text x="92" y="66" fontSize="10.5" fill="#6b6f80" textAnchor="end">遅い</text>
      <text x="50" y="66" fontSize="10.5" fill="#3a9a5c" textAnchor="middle">{TARGET}秒</text>
      {x !== null && <path d={`M${x} 44 l-5 -8 h10 z`} fill="var(--seat)" stroke="#26324f" strokeWidth="0.8" />}
    </svg>
  );
}

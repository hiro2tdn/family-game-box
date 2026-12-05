import { roundsGame } from "../../platform/ui/RoundsBoard";
import { HAND_NAMES, rules } from "./rules";

/** グー・チョキ・パーの絵（オリジナル） */
function Hand({ hand }: { hand: string }) {
  const skin = "#f6c9a0";
  const line = "#8a5a3a";
  return (
    <svg viewBox="0 0 60 60" width="40" height="40" role="img" aria-label={HAND_NAMES[hand]}>
      {hand === "gu" && <rect x="12" y="16" width="36" height="32" rx="14" fill={skin} stroke={line} strokeWidth="3" />}
      {hand === "choki" && (
        <>
          <rect x="16" y="6" width="10" height="28" rx="5" fill={skin} stroke={line} strokeWidth="3" transform="rotate(-12 21 34)" />
          <rect x="32" y="6" width="10" height="28" rx="5" fill={skin} stroke={line} strokeWidth="3" transform="rotate(12 37 34)" />
          <rect x="12" y="28" width="36" height="24" rx="11" fill={skin} stroke={line} strokeWidth="3" />
        </>
      )}
      {hand === "pa" && (
        <>
          {[0, 1, 2, 3].map((k) => (
            <rect key={k} x={11 + k * 9.5} y={6 + (k === 0 || k === 3 ? 6 : 0)} width="8" height="26" rx="4" fill={skin} stroke={line} strokeWidth="2.5" />
          ))}
          <rect x="4" y="30" width="16" height="8" rx="4" fill={skin} stroke={line} strokeWidth="2.5" transform="rotate(-30 12 34)" />
          <rect x="11" y="26" width="38" height="28" rx="12" fill={skin} stroke={line} strokeWidth="3" />
        </>
      )}
    </svg>
  );
}

export const rps = roundsGame(rules, {
  label: (p) => (
    <>
      <Hand hand={String(p)} />
      <span>{HAND_NAMES[String(p)]}</span>
    </>
  ),
  columns: 3,
});

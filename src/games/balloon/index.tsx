import { roundsGame } from "../../platform/ui/RoundsBoard";
import { rules } from "./rules";

export const balloon = roundsGame(rules, {
  label: (p) => `${p}回`,
  columns: 5,
  hint: () => "何回ふくらませる？",
  extra: () => (
    <svg viewBox="0 0 60 70" width="90" height="105" aria-hidden="true">
      <ellipse cx="30" cy="28" rx="22" ry="26" fill="#e77a8e" stroke="#26324f" strokeWidth="2" />
      <ellipse cx="22" cy="18" rx="5" ry="8" fill="#fff" opacity="0.5" />
      <path d="M27 54 h6 l-3 4z" fill="#e77a8e" stroke="#26324f" strokeWidth="1.5" />
      <path d="M30 58 q-4 6 0 12" stroke="#26324f" strokeWidth="1.2" fill="none" />
    </svg>
  ),
});

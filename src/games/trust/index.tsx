import { roundsGame } from "../../platform/ui/RoundsBoard";
import { rules } from "./rules";

export const trust = roundsGame(rules, {
  label: (p) => (p === "share" ? "わける" : "ひとりじめ"),
  columns: 2,
  hint: () => "わける？ ひとりじめ？",
});

import { roundsGame } from "../../platform/ui/RoundsBoard";
import { rules } from "./rules";

export const average = roundsGame(rules, { label: (p) => String(p), columns: 5, hint: () => "数を1つえらんでね" });

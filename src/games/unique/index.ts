import { roundsGame } from "../../platform/ui/RoundsBoard";
import { rules } from "./rules";

export const unique = roundsGame(rules, { label: (p) => String(p), columns: 4, hint: () => "かぶらなそうな数をえらんでね" });

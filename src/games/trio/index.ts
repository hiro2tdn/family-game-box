import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { Play } from "./Play";
import { rules } from "./rules";

export const trio = challengeGame(rules, Play);

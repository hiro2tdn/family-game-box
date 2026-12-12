import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { Play, Shot } from "./Play";
import { rules } from "./rules";

export const stopwatch = challengeGame(rules, Play, Shot);

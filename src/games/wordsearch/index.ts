import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { Play } from "./Play";
import { rules } from "./rules";

export const wordsearch = challengeGame(rules, Play);

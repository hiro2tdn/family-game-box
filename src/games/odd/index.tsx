import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { PICTURES, PictureArt } from "../../platform/ui/Pictures";
import { quizPlay } from "../../platform/ui/QuizPlay";
import { questionsOf, rules, TIME } from "./rules";

const Play = quizPlay({
  time: TIME,
  questionsOf,
  view: (q, i) => ({
    prompt: "違う絵は どれ？",
    columns: q.size,
    maxColumns: 5,
    choices: Array.from({ length: q.size * q.size }, (_, k) => ({
      key: `${i}-${k}`,
      ok: k === q.at,
      label: <PictureArt pic={PICTURES[k === q.at ? q.odd : q.base]} />,
    })),
  }),
});
export const odd = challengeGame(rules, Play);

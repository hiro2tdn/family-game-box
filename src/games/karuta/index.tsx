import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { PICTURES, PictureArt } from "../../platform/ui/Pictures";
import { quizPlay } from "../../platform/ui/QuizPlay";
import { questionsOf, rules, TIME } from "./rules";

const Play = quizPlay({
  time: TIME,
  questionsOf,
  view: (q) => ({
    prompt: <>「{PICTURES[q.answer].name}」</>,
    columns: q.cards.length > 4 ? 3 : 2,
    maxColumns: 3,
    choices: q.cards.map((c) => ({ key: c, ok: c === q.answer, label: <PictureArt pic={PICTURES[c]} /> })),
  }),
});
export const karuta = challengeGame(rules, Play);

import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { PICTURES, PictureArt } from "../../platform/ui/Pictures";
import { quizPlay } from "../../platform/ui/QuizPlay";
import { questionsOf, rules, TIME } from "./rules";

const Play = quizPlay({
  time: TIME,
  questionsOf,
  view: (q) => ({
    prompt: (
      <svg viewBox="0 0 100 100" width="110" height="110" aria-label="かげ" style={{ background: "#fff", borderRadius: 14, border: "2px solid #d8d2bd" }}>
        <defs>
          <filter id="kage">
            <feColorMatrix type="matrix" values="0 0 0 0 0.15  0 0 0 0 0.2  0 0 0 0 0.31  0 0 0 1 0" />
          </filter>
        </defs>
        <g filter="url(#kage)" transform={`rotate(${q.rotate} 50 50) translate(50 50) scale(${q.scale}) translate(-50 -50)`}>
          {PICTURES[q.answer].art}
        </g>
      </svg>
    ),
    columns: 2,
    choices: q.choices.map((c) => ({ key: c, ok: c === q.answer, label: <PictureArt pic={PICTURES[c]} /> })),
  }),
});
export const shadow = challengeGame(rules, Play);

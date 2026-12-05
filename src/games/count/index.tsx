import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { PICTURES, PictureArt } from "../../platform/ui/Pictures";
import { quizPlay } from "../../platform/ui/QuizPlay";
import { questionsOf, rules, TIME } from "./rules";

const Play = quizPlay({
  time: TIME,
  questionsOf,
  view: (q) => ({
    prompt: (
      <>
        <PictureArt pic={PICTURES[q.target]} size={36} /> は いくつ？
        <svg viewBox="0 0 100 100" style={{ display: "block", width: "min(84cqw, 44cqh)", background: "#fff", borderRadius: 12, border: "2px solid #d8d2bd" }}>
          {q.items.map((it, k) => (
            <svg key={k} x={it.x * 100 - 7} y={it.y * 100 - 7} width="14" height="14" viewBox="0 0 100 100">
              {PICTURES[it.pic].art}
            </svg>
          ))}
        </svg>
      </>
    ),
    choices: q.choices.map((c) => ({ key: c, ok: c === q.answer, label: c })),
  }),
});
export const count = challengeGame(rules, Play);

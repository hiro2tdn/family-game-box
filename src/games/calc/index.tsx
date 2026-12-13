import { raceGame, type RaceEventProps } from "../../platform/ui/RaceBoard";
import { quizOf, rules } from "./rules";

function Event({ seed, event, canAnswer, onAnswer, mine, reveal }: RaceEventProps) {
  const q = quizOf(seed, event);
  return (
    <>
      <p className="kit-big" style={{ fontSize: "clamp(2.6rem, min(14cqw, 9cqh), 3.6rem)" }}>
        {q.text} ＝ {reveal ? q.answer : "？"}
      </p>
      <div className="kit-row">
        {q.choices.map((c, i) => (
          <button
            key={i}
            type="button"
            className={"kit-btn is-big" + (reveal && c === q.answer ? " is-primary" : "")}
            style={{ width: "min(110px, 30cqw)", minHeight: "clamp(60px, 15cqh, 96px)", fontSize: "1.7rem", paddingInline: 0, opacity: mine === i || !reveal || c === q.answer ? 1 : 0.5 }} // 答えの桁が変わっても、ボタンの大きさは同じ
            disabled={!canAnswer}
            onPointerDown={() => onAnswer(i)}
          >
            {c}
          </button>
        ))}
      </div>
    </>
  );
}
export const calc = raceGame(rules, Event, "正しい答えを早く押す！");

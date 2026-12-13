import { raceGame, type RaceEventProps } from "../../platform/ui/RaceBoard";
import { cardOf, COLORS, isMatch, rules } from "./rules";

function Event({ seed, event, canAnswer, onAnswer, mine, reveal }: RaceEventProps) {
  const c = cardOf(seed, event);
  return (
    <>
      <div
        className="kit-panel kit-center"
        style={{ width: "min(80cqw, 300px)", height: "min(30cqh, 200px)", display: "grid", placeItems: "center", background: "#fffaf0", border: "3px solid #26324f" }}
      >
        <p className="kit-big" style={{ color: COLORS[c.ink].css, fontSize: "clamp(3.2rem, min(22cqw, 13cqh), 4.6rem)", margin: 0 }} aria-label={`${COLORS[c.word].name}という言葉`}>
          {COLORS[c.word].name}
        </p>
      </div>
      <p className="kit-sub" style={{ minHeight: "1.4em" }}>
        {reveal ? (isMatch(c) ? "同じ！ たたくのが正解" : "違う！ たたかないのが正解") : "言葉と色が同じなら、たたく！"}
      </p>
      <button
        type="button"
        className="kit-btn is-primary is-big"
        style={{ width: "min(80cqw, 300px)", minHeight: "clamp(64px, 16cqh, 110px)", fontSize: "1.8rem", opacity: mine === 0 || !reveal ? 1 : 0.6 }}
        disabled={!canAnswer}
        onPointerDown={() => onAnswer(0)}
      >
        たたく！
      </button>
    </>
  );
}
export const stroop = raceGame(rules, Event, "同じならたたく！");

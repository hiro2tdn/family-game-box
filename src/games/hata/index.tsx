import { raceGame, type RaceEventProps } from "../../platform/ui/RaceBoard";
import { ANSWER_NAMES, commandOf, FLAGS, rules } from "./rules";
import "./style.css";

/** 旗の絵（上げる：上向き、下げる：下向き） */
function Flag({ flag, down }: { flag: number; down: boolean }) {
  return (
    <svg className="ht-flag" viewBox="0 0 40 40" aria-hidden>
      <g transform={down ? "rotate(180 20 20)" : undefined}>
        <line x1={12} y1={36} x2={12} y2={4} stroke="#26324f" strokeWidth={2.5} strokeLinecap="round" />
        <path d="M 13 5 L 34 5 L 34 20 L 13 20 Z" fill={FLAGS[flag].css} stroke="#26324f" strokeWidth={2} strokeLinejoin="round" />
      </g>
    </svg>
  );
}

function Event({ seed, canAnswer, onAnswer, mine, reveal }: RaceEventProps) {
  const c = commandOf(seed);
  return (
    <>
      <div className="kit-panel kit-center ht-call">
        {/* ひっかけの指示は「、」で2行に分ける（言葉の途中で折り返さない） */}
        <p className={"kit-big ht-text" + (c.text.includes("、") ? " is-long" : "")}>
          {c.text.split("、").map((part, i, all) => (
            <span key={i}>
              {part}
              {i < all.length - 1 ? "、" : ""}
            </span>
          ))}
        </p>
      </div>
      <p className="kit-sub ht-note">
        {reveal ? (c.answer === null ? "押さないのが正解" : `正解は「${ANSWER_NAMES[c.answer]}」`) : "指示どおりに押す！"}
      </p>
      <div className="ht-buttons">
        {[0, 2, 1, 3].map((a) => {
          const flag = a >> 1;
          const down = (a & 1) === 1;
          const cls = reveal ? (c.answer === a ? " is-right" : "") : mine === a ? " is-mine" : "";
          return (
            <button key={a} type="button" className={"kit-btn ht-btn" + cls} disabled={!canAnswer} onPointerDown={() => onAnswer(a)} aria-label={ANSWER_NAMES[a]}>
              <Flag flag={flag} down={down} />
              <span>{ANSWER_NAMES[a]}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

export const hata = raceGame(rules, Event, "指示どおりに押す！");

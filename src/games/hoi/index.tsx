import { roundsGame } from "../../platform/ui/RoundsBoard";
import { DIR_ARROWS, DIR_NAMES, pointerOf, rules, type Dir } from "./rules";
import "./style.css";

export const hoi = roundsGame(rules, {
  label: (p) => `${DIR_ARROWS[p as Dir]} ${DIR_NAMES[p as Dir]}`,
  columns: 2,
  hint: (s, me) => (pointerOf(s.round, s.players) === me ? "指す向きを選んでね" : "向く方を選んでね"),
  notes: (s, picked) => s.picks.map((_x, i) => `${i === pointerOf(s.round, s.players) && s.round < s.rounds ? "指す人" : "向く人"}${picked[i] && s.round < s.rounds ? "・選んだ" : ""}`),
  extra: (s, me, labels) => {
    const p = pointerOf(s.round, s.players);
    const over = s.round >= s.rounds;
    return (
      <div className="kit-table-area hoi-call">
        <p className="kit-big">{over ? "おしまい" : "あっち向いて…"}</p>
        <p className="kit-sub">{over ? " " : p === me ? "自分が指す番です" : `${labels[p]}が指します`}</p>
      </div>
    );
  },
});

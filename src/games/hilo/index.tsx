import { cardOf } from "../../platform/kit/cards";
import { PlayingCard } from "../../platform/ui/PlayingCard";
import { roundsGame } from "../../platform/ui/RoundsBoard";
import { RANKS, rules } from "./rules";

export const hilo = roundsGame(rules, {
  label: (p) => (p === "hi" ? "大きい ↑" : "小さい ↓"),
  columns: 2,
  hint: () => "次のカードは大きい？小さい？",
  extra: (s) =>
    s.round < s.rounds ? (
      <div className="kit-table-area">
        <p className="kit-sub">場のカード</p>
        <div className="kit-row">
          <PlayingCard card={cardOf(s.extra.deck[s.extra.pos], RANKS)} />
          <PlayingCard card={null} label="次のカード" />
        </div>
      </div>
    ) : null,
});

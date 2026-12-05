import { roundsGame } from "../../platform/ui/RoundsBoard";
import { rules } from "./rules";

export const bidcards = roundsGame(rules, {
  label: (p) => <span className="bid-card">{p}</span>,
  columns: 5,
  hint: () => "出すカードをえらんでね",
  extra: (s) =>
    s.round < s.rounds ? (
      <div className="kit-table-area">
        <p className="kit-sub">お宝</p>
        <p className="kit-big" style={{ color: s.extra.prizes[s.round] < 0 ? "#ffb3a8" : "#fff4b8" }}>
          {s.extra.prizes[s.round] > 0 ? "+" : ""}
          {s.extra.prizes[s.round]}
        </p>
        <p className="kit-sub" style={{ color: "#e8f3ea" }}>のこり：{s.extra.prizes.slice(s.round + 1).join("・") || "なし"}</p>
      </div>
    ) : null,
});

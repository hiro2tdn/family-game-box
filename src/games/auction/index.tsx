import { roundsGame } from "../../platform/ui/RoundsBoard";
import { rules } from "./rules";

export const auction = roundsGame(rules, {
  label: (p) => `${p}まい`,
  columns: 5,
  hint: () => "出すコインの数をえらんでね",
  notes: (s) => s.extra.coins.map((c, i) => `コイン${c}${s.picks[i] !== null && s.round < s.rounds ? "・えらんだ" : ""}`),
  extra: (s) =>
    s.round < s.rounds ? (
      <div className="kit-table-area">
        <p className="kit-sub" style={{ color: "#e8f3ea" }}>お宝</p>
        <p className="kit-big" style={{ color: "#fff4b8" }}>{s.extra.items[s.round]}点</p>
        <p className="kit-sub" style={{ color: "#e8f3ea" }}>このあと：{s.extra.items.slice(s.round + 1).join("・") || "なし"}</p>
      </div>
    ) : null,
});

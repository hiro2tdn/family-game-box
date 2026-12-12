import { roundsGame } from "../../platform/ui/RoundsBoard";
import { HAND_NAMES, HANDS, rules, type Hand } from "./rules";
import "./style.css";

export const rpscards = roundsGame(rules, {
  label: (p) => HAND_NAMES[p as Hand],
  columns: 3,
  hint: () => "出すカードを選んでね",
  notes: (s) => s.extra.left.map((l, i) => `残り${l.reduce((a, b) => a + b, 0)}枚${s.picks[i] !== null && s.round < s.rounds ? "・選んだ" : ""}`),
  extra: (s, _me, labels) => (
    <div className="rc-area">
      <div className="kit-table-area rc-prize">
        <p className="kit-sub">お宝</p>
        <p className="kit-big">{s.round < s.rounds ? `★${s.extra.prizes[s.round] + s.extra.carry}` : "—"}</p>
        <p className="kit-sub">{s.extra.carry > 0 && s.round < s.rounds ? `（あいこの★${s.extra.carry}つき）` : " "}</p>
      </div>
      {/* みんなの残りのカード（席ごとに1行。いつも同じ大きさ） */}
      <table className="rc-left">
        <thead>
          <tr>
            <th />
            {HANDS.map((h) => (
              <th key={h}>{HAND_NAMES[h]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {s.extra.left.map((l, i) => (
            <tr key={i} className={`seat-c${i}`}>
              <th>{labels[i]}</th>
              {l.map((n, k) => (
                <td key={k} className={n === 0 ? "is-zero" : ""}>
                  {n}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ),
});

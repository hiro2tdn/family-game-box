import { roundsGame } from "../../platform/ui/RoundsBoard";
import { rules, SHOPS } from "./rules";

export const stock = roundsGame(rules, {
  label: (p) => (p === "sell" ? "ぜんぶ売る" : p === "wait" ? "なにもしない" : `${SHOPS[Number(String(p).slice(3))]}を買う`),
  columns: 2,
  hint: () => "売り買いをえらんでね",
  extra: (s, me) => (
    <div className="kit-panel" style={{ width: "min(100cqw, 340px)" }}>
      <table className="kit-table" style={{ width: "100%" }}>
        <thead>
          <tr>
            <th />
            {SHOPS.map((n) => (
              <th key={n}>{n}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>ねだん</th>
            {s.extra.price.map((p, k) => (
              <td key={k} style={{ fontWeight: 700 }}>
                {p}
                {s.extra.moved && <small style={{ color: s.extra.moved[k] >= 0 ? "#3a9a5c" : "#d4463c" }}> {s.extra.moved[k] >= 0 ? `+${s.extra.moved[k]}` : s.extra.moved[k]}</small>}
              </td>
            ))}
          </tr>
          {me !== null && (
            <tr>
              <th>もちかぶ</th>
              {s.extra.shares[me].map((n, k) => (
                <td key={k}>{n}</td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
      {me !== null && <p className="kit-sub">お金 {s.extra.cash[me]}</p>}
    </div>
  ),
});

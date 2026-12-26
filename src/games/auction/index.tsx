import { seatsMeLast } from "../../platform/ui/PlayerPanel";
import { roundsGame } from "../../platform/ui/RoundsBoard";
import { CARDS, prizeOf, rules } from "./rules";
import "./style.css";

export const auction = roundsGame(rules, {
  label: (p) => String(p),
  columns: 5,
  hint: () => "出す数字を選んでね",
  extra: (s, me, labels) => {
    const over = s.round >= s.rounds;
    const prize = over ? null : prizeOf(s.extra, s.round);
    return (
      <div className="au-area">
        <div className={"kit-table-area au-prize" + (prize !== null && prize < 0 ? " is-minus" : "")}>
          <p className="kit-sub">{prize === null ? "点数カード" : prize < 0 ? "一番小さい数を出した人がもらう" : "一番大きい数を出した人がもらう"}</p>
          <p className="kit-big">{prize === null ? "—" : prize > 0 ? `+${prize}` : prize}</p>
          <p className="kit-sub">{!over && s.extra.carry.length ? `（持ちこし ${s.extra.carry.join("・")} を含む）` : "\u00a0"}</p>
        </div>
        {/* みんなの残りの数字（使ったカードはみんなに見えている） */}
        <ul className="au-hands">
          {seatsMeLast(s.players, me).map((i) => (
            <li key={i} className={`seat-c${i}` + (i === me ? " is-me" : "")}>
              <span className="au-name">{labels[i]}</span>
              <span className="au-nums">
                {CARDS.map((v) => (
                  <span key={v} className={s.extra.hands[i].includes(v) ? "" : "is-used"}>
                    {v}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  },
});

import { seatsMeLast } from "../../platform/ui/PlayerPanel";
import { roundsGame } from "../../platform/ui/RoundsBoard";
import { SushiIcon } from "./art";
import { DISHES, dishOf, handSizeOf, KIND_NAMES, rules, type Kind } from "./rules";
import "./style.css";

export const sushi = roundsGame(rules, {
  label: (p) => (
    <span className="su-pick">
      <SushiIcon kind={p as Kind} />
      <span>{KIND_NAMES[p as Kind]}</span>
    </span>
  ),
  columns: 3,
  roundLabel: (s) => `${dishOf(s) + 1} / ${DISHES} 皿目・手札 ${s.extra.hands[0].length} 枚`,
  hint: () => "取るネタを選んでね",
  notes: (s, picked) => s.extra.puddings.map((v, i) => `プリン${v + s.extra.plates[i].filter((k) => k === "pudding").length}${picked[i] && s.round < s.rounds ? "・選んだ" : ""}`),
  extra: (s, me, labels) => {
    const size = handSizeOf(s.players);
    const over = s.round >= s.rounds;
    const hand = me !== null && !over ? s.extra.hands[me] : [];
    return (
      <div className="su-area">
        <ul className="su-plates">
          {seatsMeLast(s.players, me).map((i) => (
            <li key={i} className={`seat-c${i}` + (i === me ? " is-me" : "")}>
              <span className="su-name">{labels[i]}</span>
              <span className="su-row" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
                {Array.from({ length: size }, (_, k) => (
                  <span key={k} className="su-slot">
                    {s.extra.plates[i][k] && <SushiIcon kind={s.extra.plates[i][k]} size={22} />}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <div className="su-hand" aria-label="自分の手札">
          {Array.from({ length: size }, (_, k) => (
            <span key={k} className="su-slot is-hand">
              {hand[k] && <SushiIcon kind={hand[k]} size={26} />}
            </span>
          ))}
        </div>
      </div>
    );
  },
});

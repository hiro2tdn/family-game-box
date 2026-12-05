import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { MyBar, PlayerChips } from "../../platform/ui/PlayerPanel";
import { FACES } from "./art";
import { canFlip, getTurn, isOver, scoresOf, type PairsAction, type PairsState } from "./engine";
import "./style.css";

/** そろわなかった2枚を、次の人がめくったあとも見せておく時間（CPU がすぐめくっても見えるように） */
const LINGER_MS = 1400;

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<PairsState, PairsAction>) {
  const { cols, rows, cards, owner, open, last } = state;
  const turn = getTurn(state);
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const scores = scoresOf(state);

  // そろわなかった2枚は、しばらく表のまま見せる
  const [linger, setLinger] = useState<number[]>([]);
  useEffect(() => {
    if (!last || last.match) return;
    setLinger([last.a, last.b]);
    const id = window.setTimeout(() => setLinger([]), LINGER_MS + 700);
    return () => window.clearTimeout(id);
  }, [last]);

  const hint = open.length === 1 ? "もう1枚めくろう" : "カードを1枚めくろう";
  return (
    <div className="pairs">
      <PlayerChips labels={playerLabels} myPlayer={myPlayer} turn={turn} scores={scores} unit="組" />
      <div className="board-area">
        <div className="pr-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, width: `min(100cqw, 100cqh * ${(cols * 3) / (rows * 4)})` }}>
          {cards.map((face, i) => {
            const own = owner[i];
            const up = own >= 0 || open.includes(i) || linger.includes(i);
            const can = myTurn && canFlip(state, i);
            const isNew = !!last && (last.a === i || last.b === i);
            return (
              <button
                key={i}
                className={
                  "pr-card" +
                  (up ? " is-up" : "") +
                  (own >= 0 ? ` is-taken seat-c${own}` : "") +
                  (isNew && last?.match ? " is-match" : "") +
                  (can ? " can" : "")
                }
                disabled={!can}
                onClick={() => can && onAction({ type: "flip", pos: i })}
                aria-label={up ? FACES[face].name + (own >= 0 ? `（${playerLabels[own]}）` : "") : `${i + 1}枚目（伏せてある）`}
              >
                <span className="pr-inner">
                  <span className="pr-back" />
                  <span className="pr-front">{up && <img src={FACES[face].src} alt="" />}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <MyBar
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={turn}
        scores={scores}
        unit="組"
        hint={hint}
        canResign={!disabled && !isOver(state)}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      />
    </div>
  );
}

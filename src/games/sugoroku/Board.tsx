import type { BoardProps } from "../../platform/types";
import { CHARACTER_ICONS } from "../../characters";
import { Die } from "../../platform/ui/Die";
import { MyBar, PlayerChips } from "../../platform/ui/PlayerPanel";
import { cellAt, getTurn, specialText, type SugorokuAction, type SugorokuState } from "./engine";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<SugorokuState, SugorokuAction>) {
  const { cols, rows, length, specials, pos, last } = state;
  const turn = getTurn(state);
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const left = pos.map((p) => length - 1 - p);
  const lastText = last
    ? `${playerLabels[last.player]}：${last.die}が出て、` +
      (last.to >= length - 1 ? "ゴール！" : last.special ? `「${specialText(last.special)}」のマス` : `${last.to}マス目へ`) +
      (last.skipped.length ? `。${last.skipped.map((p) => playerLabels[p]).join("・")}は1回休み` : "")
    : "サイコロをふって、ゴールをめざそう";

  return (
    <div className="sugoroku">
      <PlayerChips labels={playerLabels} myPlayer={myPlayer} turn={turn} scores={left} unit="マス" />
      <div className="board-area">
        <div className="sg-board" style={{ width: `min(100cqw, 100cqh * ${cols / rows})`, aspectRatio: `${cols} / ${rows}` }}>
          {Array.from({ length }, (_, i) => {
            const { r, c } = cellAt(state, i);
            const sp = specials[i];
            const kind = i === 0 ? "start" : i === length - 1 ? "goal" : sp?.kind ?? "plain";
            return (
              <div key={i} className={`sg-cell sg-${kind}`} style={{ gridRow: r + 1, gridColumn: c + 1 }}>
                {i === 0 ? (
                  "スタート"
                ) : i === length - 1 ? (
                  <>
                    <img src={CHARACTER_ICONS.mugio} alt="" />
                    ゴール
                  </>
                ) : sp ? (
                  specialText(sp)
                ) : (
                  <small>{i}</small>
                )}
              </div>
            );
          })}
          {pos.map((p, seat) => {
            const { r, c } = cellAt(state, p);
            // 同じマスにいる人は少しずらす
            const k = pos.slice(0, seat).filter((q) => q === p).length;
            return (
              <span
                key={seat}
                className={`sg-token seat-c${seat}` + (last?.player === seat ? " is-moved" : "")}
                style={{ left: `${((c + 0.28 + (k % 2) * 0.44) / cols) * 100}%`, top: `${((r + 0.3 + Math.floor(k / 2) * 0.4) / rows) * 100}%` }}
                aria-label={`${playerLabels[seat]}：${p}マス目`}
              >
                {[...(playerLabels[seat] ?? "")][0]}
              </span>
            );
          })}
        </div>
      </div>
      <div className="sg-roll">
        <Die key={state.rolls} value={last?.die ?? 0} size={52} rolling={!!last} />
        <p className="sg-last" aria-live="polite">{lastText}</p>
        <button className="btn btn-primary" disabled={!myTurn} onClick={() => myTurn && onAction({ type: "roll" })}>
          ふる
        </button>
      </div>
      <MyBar
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={turn}
        scores={left}
        unit="マス"
        hint="「ふる」でサイコロをふろう"
        canResign={!disabled && state.winner < 0}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      />
    </div>
  );
}

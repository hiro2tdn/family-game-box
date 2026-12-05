import { useEffect, useState } from "react";
import { neighborsOf } from "../../platform/kit/grid";
import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { canAttack, cellsOf, G, isOver, largest, type DiceWarAction, type DiceWarState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<DiceWarState, DiceWarAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [state.rolls, state.turns]);
  const targets = new Set(sel !== null ? neighborsOf(G, sel).filter((to) => canAttack(state, myPlayer!, sel, to)) : []);
  const last = state.last;
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  return (
    <GameFrame
      className="dicewar"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={Array.from({ length: state.players }, (_, p) => cellsOf(state, p))}
      unit="マス"
      notes={Array.from({ length: state.players }, (_, p) => `つながり ${largest(state, p)}`)}
      hint={sel === null ? "せめるマス（2こ以上）をえらんでね" : "せめこむ先をえらんでね"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="dw-log" aria-live="polite">
        {last && "atk" in last ? (
          <>
            <span>
              <Die value={last.atk[0]} size={20} /> {sum(last.atk)}
            </span>
            <span>たい</span>
            <span>
              <Die value={last.def[0]} size={20} /> {sum(last.def)}
            </span>
            <strong>{last.win ? `${playerLabels[last.seat]}の勝ち！` : `${playerLabels[last.seat]}の負け…`}</strong>
          </>
        ) : last && "gain" in last ? (
          <span>{playerLabels[last.seat]}のサイコロが {last.gain}こ ふえた</span>
        ) : (
          <span>サイコロの数が多いほど強いよ</span>
        )}
      </div>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="68cqh"
        className="dw-board"
        cell={(i) => {
          const o = state.owner[i];
          const mine = myTurn && o === myPlayer && state.dice[i] >= 2;
          return {
            seat: o,
            can: mine || targets.has(i),
            className: "is-seat" + (sel === i ? " dw-sel" : "") + (targets.has(i) ? " dw-target" : "") + (last && "to" in last && (last.to === i || last.from === i) ? " is-last" : ""),
            content: <span className="dw-n">{state.dice[i]}</span>,
          };
        }}
        onCell={(i) => {
          if (sel !== null && targets.has(i)) onAction({ type: "attack", from: sel, to: i });
          else if (state.owner[i] === myPlayer) setSel(sel === i ? null : i);
        }}
      />
      {myTurn && (
        <button type="button" className="kit-btn is-primary" onClick={() => onAction({ type: "end" })}>
          おわる（サイコロ＋{largest(state, myPlayer!)}）
        </button>
      )}
    </GameFrame>
  );
}

import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { isOver, MAX_H, pointsOf, SIZE, type StacksAction, type StacksState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<StacksState, StacksAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  return (
    <GameFrame
      className="stacks"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={pointsOf(state)}
      unit="点"
      notes={state.left.map((x) => `のこり ${x}こ`)}
      hint="こまを置くマスをタップ"
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">いちばん上の色が持ち主。数字は高さ（＝点）。{MAX_H}だんでおしまい</p>
      <GridBoard
        cols={SIZE}
        rows={SIZE}
        fit="70cqh"
        className="st-board"
        cell={(i) => {
          const st = state.stacks[i];
          const top = st.length ? st[st.length - 1] : -1;
          return {
            can: myTurn && st.length < MAX_H,
            seat: top,
            className: (st.length >= MAX_H ? "st-full" : "") + (state.last === i ? " is-last" : ""),
            content: st.length ? (
              <span className="st-tower">
                {st.map((p, k) => (
                  <i key={k} className={`seat-c${p}`} />
                ))}
                <b>{st.length}</b>
              </span>
            ) : null,
          };
        }}
        onCell={(at) => onAction({ type: "put", at })}
      />
    </GameFrame>
  );
}

import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { G, isOver, leftOf, sunk, type ShipsAction, type ShipsState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ShipsState, ShipsAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const others = Array.from({ length: state.players }, (_, p) => p).filter((p) => p !== myPlayer && leftOf(state, p) > 0);
  const [target, setTarget] = useState<number>(others[0] ?? -1);
  useEffect(() => {
    if (!others.includes(target)) setTarget(others[0] ?? -1);
  }, [others, target]);
  const last = state.last;
  const sea = (p: number, show: boolean, can: boolean, small?: boolean) => (
    <GridBoard
      cols={G.cols}
      rows={G.rows}
      fit={small ? "17cqh" : "46cqh"}
      className={"bs-sea" + (small ? " is-small" : "")}
      cell={(i) => {
        const shot = state.shots[p][i];
        const ship = state.seas[p][i];
        const hit = shot >= 0 && ship >= 0;
        return {
          can: can && shot < 0,
          className: (hit ? (sunk(state, p, ship) ? "bs-sunk" : "bs-hit") : shot >= 0 ? "bs-miss" : show && ship >= 0 ? "bs-ship" : "") + (last?.target === p && last.at === i ? " is-last" : ""),
          content: hit ? "✕" : shot >= 0 ? "・" : null,
        };
      }}
      onCell={(at) => onAction({ type: "shoot", target: p, at })}
    />
  );
  return (
    <GameFrame
      className="battleship"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={Array.from({ length: state.players }, (_, p) => leftOf(state, p))}
      unit="マス"
      hint="うつ相手とマスをえらんでね"
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? `${playerLabels[last.seat]}が ${playerLabels[last.target]}の海をうった → ${last.sunk ? "しずめた！" : last.hit ? "当たり！" : "はずれ"}` : "当たったらもう1回うてるよ"}
      </p>
      {others.length > 1 && (
        <div className="kit-row">
          {others.map((p) => (
            <button key={p} type="button" className={`kit-btn seat-c${p}` + (target === p ? " is-selected" : "")} onClick={() => setTarget(p)}>
              {playerLabels[p]}の海
            </button>
          ))}
        </div>
      )}
      {target >= 0 && (
        <>
          <p className="kit-sub">{playerLabels[target]}の海（のこり {leftOf(state, target)}マス）</p>
          {sea(target, over, myTurn)}
        </>
      )}
      {myPlayer !== null && (
        <>
          <p className="kit-sub">あなたの海</p>
          {sea(myPlayer, true, false, true)}
        </>
      )}
    </GameFrame>
  );
}

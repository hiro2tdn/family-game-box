import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { isOver, MAX_TAKE, type NimAction, type NimState } from "./rules";
import "./style.css";

const CANDY = ["#f28c8c", "#f5c04a", "#8cc8f2", "#a6dd8b", "#d7a6f2"];

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<NimState, NimAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const last = state.last;
  return (
    <GameFrame
      className="nim"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={state.stars}
      unit="★"
      hint={`取りたいところまでのおかしをタップ（1〜${MAX_TAKE}こ）`}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg">
        {last ? `${playerLabels[last.seat]}が ${last.take}こ取りました${last.star ? "。最後の1こで星ゲット！" : ""}` : "最後の1こを取ると星がもらえるよ"}
      </p>
      <div className="nim-piles">
        {state.piles.map((n, pile) => (
          <div key={pile} className={"nim-pile" + (last?.pile === pile ? " is-last" : "")}>
            <span className="nim-count">{n === 0 ? "★" : `${n}こ`}</span>
            <div className="nim-stack">
              {Array.from({ length: n }, (_, k) => {
                // k = 0 がいちばん上。上から k+1 こ取る
                const can = myTurn && k < MAX_TAKE;
                return (
                  <button
                    key={k}
                    type="button"
                    className={"nim-candy" + (can ? " can" : "")}
                    style={{ "--candy": CANDY[pile % CANDY.length] } as React.CSSProperties}
                    disabled={!can}
                    onClick={() => onAction({ type: "take", pile, n: k + 1 })}
                    aria-label={`${pile + 1}番目の山から${k + 1}こ取る`}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </GameFrame>
  );
}

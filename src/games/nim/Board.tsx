import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { isOver, type NimAction, type NimState } from "./rules";
import "./style.css";

const CANDY = ["#f28c8c", "#f5c04a", "#8cc8f2", "#a6dd8b", "#d7a6f2"];

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<NimState, NimAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(state) ? -1 : state.turn);
  const last = state.last;
  return (
    <GameFrame className="nim" {...frame} hint="取りたいところまでタップしてね">
      <p className="kit-msg">{last ? `${playerLabels[last.seat]}が ${last.take}個取りました` : "最後の1個を取った人の勝ち"}</p>
      <div className="nim-piles">
        {state.piles.map((n, pile) => (
          <div key={pile} className={"nim-pile" + (last?.pile === pile ? " is-last" : "")}>
            <span className="nim-count">{n}個</span>
            <div className="nim-stack">
              {Array.from({ length: n }, (_, k) => (
                // k = 0 が一番上。上から k+1 個取る
                <button
                  key={k}
                  type="button"
                  className={"nim-candy" + (myTurn ? " can" : "")}
                  style={{ "--candy": CANDY[pile % CANDY.length] } as React.CSSProperties}
                  disabled={!myTurn}
                  onClick={() => onAction({ type: "take", pile, n: k + 1 })}
                  aria-label={`${pile + 1}番目の山から${k + 1}個取る`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </GameFrame>
  );
}

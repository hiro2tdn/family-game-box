import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GOAL, winnerOf, type PigAction, type PigState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<PigState, PigAction>) {
  const { over, myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, winnerOf(state) >= 0 ? -1 : state.turn);
  const last = state.last;
  return (
    <GameFrame
      className="pig"
      {...frame}
      scores={state.totals}
      unit="点"
      hint="振る？ やめる？"
    >
      <p className="kit-sub">{GOAL}点で勝ち</p>
      <Die key={state.rolls} value={state.die} size={128} rolling={state.die > 0} />
      <p className="kit-msg" aria-live="polite">
        {last?.kind === "bust" ? `1が出た！ ${playerLabels[last.seat]}の${last.points}点はなしに…` : last?.kind === "bank" ? `${playerLabels[last.seat]}が ${last.points}点 をゲット` : " "}
      </p>
      {!over && (
        <div className="kit-panel kit-center">
          <p className="kit-sub">{playerLabels[state.turn]}がためている点</p>
          <p className="kit-big">{state.pot}</p>
          {/* ボタンの場所は、ほかの人の番でも取っておく（欄の大きさを変えない） */}
          <div className="kit-row" style={myTurn ? undefined : { visibility: "hidden" }}>
            <button type="button" className="kit-btn is-primary is-big" disabled={!myTurn} onClick={() => onAction({ type: "roll" })}>
              振る
            </button>
            <button type="button" className="kit-btn is-big" disabled={!myTurn || state.pot === 0} onClick={() => onAction({ type: "stop" })}>
              やめる
            </button>
          </div>
        </div>
      )}
    </GameFrame>
  );
}

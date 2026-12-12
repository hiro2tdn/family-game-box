import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { AUTO, countAt, G, isOver, type MinesAction, type MinesState } from "./rules";
import "./style.css";

const NUM_COLORS = ["", "#3f7fc8", "#3a9a5c", "#d4463c", "#8a5cc8", "#9a5b00", "#2a9fa8", "#26324f", "#5b6787"];

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<MinesState, MinesAction>) {
  const { over, myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(state) ? -1 : state.turn);
  const last = state.last;
  return (
    <GameFrame
      className="mines"
      {...frame}
      scores={state.scores}
      unit="点"
      hint="開けるマスをタップ"
    >
      <p className="kit-msg" aria-live="polite">
        {last ? (last.boom ? `${playerLabels[last.seat]}がおばけを開けた！ ${last.count}点` : `${playerLabels[last.seat]}が開けて ${last.count}点`) : "開けたマスの数字が点（0は1点）"}
      </p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="80cqh"
        className="mn-board"
        cell={(i) => {
          const o = state.open[i];
          if (o < 0) return { can: myTurn, className: over && state.mines[i] ? "mn-mine" : "mn-shut", content: over && state.mines[i] ? <Ghost /> : null, label: "空いていないマス" };
          if (state.mines[i]) return { className: "mn-mine is-last", content: <Ghost /> };
          const n = countAt(state, i);
          // 自動で開いたマスはだれの点でもないので、色をつけない
          return {
            className: "mn-open" + (o === AUTO ? " is-auto" : "") + (last?.at === i ? " is-last" : ""),
            seat: o === AUTO ? undefined : o,
            content: n ? <span style={{ color: NUM_COLORS[n] }}>{n}</span> : null,
          };
        }}
        onCell={(at) => onAction({ type: "open", at })}
      />
    </GameFrame>
  );
}

function Ghost() {
  return (
    <svg viewBox="0 0 20 20" width="70%" aria-label="おばけ">
      <path d="M4 18V9a6 6 0 0 1 12 0v9l-2-1.6-2 1.6-2-1.6-2 1.6-2-1.6z" fill="#fff" stroke="#26324f" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="8" cy="9.5" r="1.3" fill="#26324f" />
      <circle cx="12" cy="9.5" r="1.3" fill="#26324f" />
      <ellipse cx="10" cy="13" rx="1.2" ry="1.5" fill="#26324f" />
    </svg>
  );
}

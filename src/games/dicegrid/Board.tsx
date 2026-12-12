import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { cellsOf, diceOf, G, isOver, longest, spotsOf, type DiceGridAction, type DiceGridState } from "./rules";
import "./style.css";

/** 盤は見出し（サイコロの目）の行と列をつけて 7×7 で描く */
const N = G.cols + 1;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<DiceGridState, DiceGridAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(s) ? -1 : s.turn);
  const spots = new Set(isOver(s) ? [] : spotsOf(s));
  const [a, b] = diceOf(s);
  const last = s.last;
  const msg = !last
    ? "サイコロの目の場所が取れるよ"
    : last.kind === "pass"
      ? `${playerLabels[last.seat]}は取れるマスがなかった`
      : last.kind === "steal"
        ? `${playerLabels[last.seat]}が${playerLabels[last.from]}のマスをうばった！`
        : last.kind === "lock"
          ? `${playerLabels[last.seat]}がマスを固めた`
          : `${playerLabels[last.seat]}がマスを取った`;
  return (
    <GameFrame
      className="dicegrid"
      {...frame}
      scores={Array.from({ length: s.players }, (_, p) => cellsOf(s, p))}
      unit="マス"
      notes={Array.from({ length: s.players }, (_, p) => `並び ${longest(s.owner, p)}`)}
      hint={spots.size ? "光っているマスを選んでね" : "取れるマスがありません"}
    >
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      <div className="dg-dice">
        <Die value={isOver(s) ? 0 : a} size={40} label={`たて ${a}`} />
        <Die value={isOver(s) ? 0 : b} size={40} label={`よこ ${b}`} />
        <span className="kit-sub">{isOver(s) ? "" : `${playerLabels[s.turn]}のサイコロ`}</span>
      </div>
      <GridBoard
        cols={N}
        rows={N}
        fit="66cqh"
        className="dg-board"
        cell={(k) => {
          const r = Math.floor(k / N) - 1;
          const c = (k % N) - 1;
          if (r < 0 || c < 0) return { className: "dg-head", content: r < 0 && c < 0 ? "" : String((r < 0 ? c : r) + 1) };
          const i = r * G.cols + c;
          const o = s.owner[i];
          return {
            seat: o >= 0 ? o : undefined,
            can: myTurn && spots.has(i),
            className: (o >= 0 ? "is-seat" : "") + (!myTurn && spots.has(i) ? " dg-spot" : "") + (last?.at === i ? " is-last" : ""),
            content: s.locked[i] ? <span className="dg-lock" aria-label="固まったマス" /> : null,
            label: `たて${r + 1} よこ${c + 1}`,
          };
        }}
        onCell={(k) => onAction({ type: "take", at: (Math.floor(k / N) - 1) * G.cols + (k % N) - 1 })}
      />
      <button type="button" className={"kit-btn dg-pass" + (myTurn && spots.size === 0 ? "" : " is-off")} disabled={!myTurn || spots.size > 0} onClick={() => onAction({ type: "pass" })}>
        取れないので次へ
      </button>
    </GameFrame>
  );
}

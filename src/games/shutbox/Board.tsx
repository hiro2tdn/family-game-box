import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame } from "../../platform/ui/GameFrame";
import { combos, isOver, ROUNDS, TILES, type ShutAction, type ShutState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ShutState, ShutAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const [sel, setSel] = useState<number[]>([]);
  useEffect(() => setSel([]), [state.rolls]);
  const target = state.dice.reduce((a, b) => a + b, 0);
  const picking = myTurn && state.phase === "shut";
  const total = sel.reduce((a, b) => a + b, 0);
  // えらべるふた：今えらんでいるものと合わせて、どれかの組み合わせに入るもの
  const usable = new Set(picking ? combos(state.open, target).filter((c) => sel.every((x) => c.includes(x))).flat() : []);
  const last = state.last;
  return (
    <GameFrame
      className="shutbox"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={state.scores}
      unit="点"
      hint={state.phase === "roll" ? "サイコロをふってね" : `合計 ${target} になるように、ふたをえらんでね`}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(ROUNDS, Math.floor(state.turns / state.players) + 1)} / {ROUNDS} 回め　点は少ないほどよい
      </p>
      <p className="kit-msg" aria-live="polite">
        {last ? (last.left === 0 ? `${playerLabels[last.seat]}がぜんぶしめた！ 0点` : `${playerLabels[last.seat]}は のこり ${last.left}点 でおわり`) : `${playerLabels[state.turn] ?? ""}の番`}
      </p>
      <div className="sb-box">
        {Array.from({ length: TILES }, (_, i) => i + 1).map((t) => {
          const isOpen = state.open.includes(t);
          const on = sel.includes(t);
          const can = picking && isOpen && (on || usable.has(t));
          return (
            <button
              key={t}
              type="button"
              className={"sb-tile" + (isOpen ? "" : " is-shut") + (on ? " is-on" : "") + (can ? " can" : "")}
              disabled={!can}
              onClick={() => setSel(on ? sel.filter((x) => x !== t) : [...sel, t])}
            >
              {t}
            </button>
          );
        })}
      </div>
      <div className="kit-row">
        {state.dice.map((d, i) => (
          <Die key={`${state.rolls}-${i}`} value={d} size={64} rolling />
        ))}
        {state.dice.length === 0 && <Die value={0} size={64} />}
      </div>
      {myTurn && state.phase === "roll" && (
        <button type="button" className="kit-btn is-primary is-big" onClick={() => onAction({ type: "roll" })}>
          ふる
        </button>
      )}
      {picking && (
        <button
          type="button"
          className="kit-btn is-primary is-big"
          disabled={total !== target}
          onClick={() => {
            onAction({ type: "shut", tiles: sel });
            setSel([]);
          }}
        >
          しめる（{total} / {target}）
        </button>
      )}
    </GameFrame>
  );
}

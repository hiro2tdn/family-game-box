import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { usePieceMove } from "../../platform/ui/usePieceMove";
import { G, isOver, MAX_HEIGHT, scoreOf, targetsOf, topOf, type StacksAction, type StacksState } from "./rules";
import "./style.css";

/** 山の絵：下から上へ、少しずつずらした円盤 */
function Pile({ pile }: { pile: number[] }) {
  return (
    <svg viewBox="0 0 100 100" width="92%" height="92%" aria-hidden="true">
      {pile.map((p, k) => {
        const y = 74 - k * 16;
        return (
          <g key={k}>
            <ellipse cx="50" cy={y + 6} rx="34" ry="13" fill="#26324f" />
            <ellipse cx="50" cy={y} rx="34" ry="13" fill={`var(--seat${p})`} stroke="#26324f" strokeWidth="4" />
          </g>
        );
      })}
    </svg>
  );
}

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<StacksState, StacksAction>) {
  const s = state;
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(s) ? -1 : s.turn);
  const [dropKey, setDropKey] = useState<number | null>(null);
  const dropping = myTurn && dropKey === s.moves;
  const { sel, targets, canTap, tap } = usePieceMove({
    active: myTurn && !dropping,
    resetKey: s.moves,
    targetsFrom: (i) => (topOf(s, i) === myPlayer ? [...targetsOf(s, i).keys()] : []),
    onMove: (from, to) => onAction({ type: "move", from, to }),
  });
  const reserve = myPlayer !== null && myPlayer >= 0 ? (s.reserve[myPlayer] ?? 0) : 0;
  const lift = sel !== null ? targetsOf(s, sel) : null;
  const last = s.last;
  const msg = last
    ? last.taken || last.kept
      ? `${playerLabels[last.seat]}が` + [last.taken ? `${last.taken}個取った！` : "", last.kept ? `持ちゴマ+${last.kept}` : ""].filter(Boolean).join("　")
      : `${playerLabels[last.seat]}が${last.from < 0 ? "持ちゴマを置いた" : "動かした"}`
    : `山は${MAX_HEIGHT}個まで。はみ出た下のコマを取れます`;
  return (
    <GameFrame
      className="stacks"
      {...frame}
      scores={Array.from({ length: s.players }, (_, p) => scoreOf(s, p))}
      unit="個"
      notes={s.reserve.map((x) => (x ? `持ちゴマ ${x}` : undefined))}
      hint={dropping ? "持ちゴマを置くマスを選んでね" : sel === null ? "一番上が自分の色の山を選んでね" : "光ったマスへ動かせるよ"}
    >
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="66cqh"
        className="st-board"
        cell={(i) => {
          const pile = s.stacks[i];
          const k = lift?.get(i);
          return {
            can: dropping || canTap(i),
            className: (sel === i ? "st-sel" : "") + (targets.has(i) ? " st-target" : "") + (last?.to === i ? " is-last" : ""),
            content: (
              <>
                {pile.length > 0 && <Pile pile={pile} />}
                <span className="st-lift">{k !== undefined ? `${k}個` : ""}</span>
              </>
            ),
            label: pile.length ? `${pile.length}個の山` : "空き",
          };
        }}
        onCell={(i) => {
          if (dropping) {
            setDropKey(null);
            onAction({ type: "drop", at: i });
          } else tap(i);
        }}
      />
      <div className="kit-row st-actions">
        <button type="button" className={"kit-btn" + (dropping ? " is-selected" : "")} disabled={!myTurn || reserve === 0} onClick={() => setDropKey(dropping ? null : s.moves)}>
          {dropping ? "やめる" : `持ちゴマを置く（${reserve}個）`}
        </button>
      </div>
    </GameFrame>
  );
}

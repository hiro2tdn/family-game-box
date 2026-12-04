import { useMemo, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { COLS, movesFrom, dropTargets, pieceDef, ROWS } from "./engine";
import type { HoshizoraAction, HoshizoraState, PlayerId, Pos } from "./types";

type Selection = { kind: "cell"; pos: Pos } | { kind: "hand"; piece: string } | null;

function PieceFace({ id, upsideDown }: { id: string; upsideDown: boolean }) {
  const def = pieceDef(id);
  return (
    <span className={`piece piece-${id}` + (upsideDown ? " upside-down" : "")} title={def.name}>
      <span className="piece-symbol">{def.symbol}</span>
      <span className="piece-name">{def.name}</span>
    </span>
  );
}

function Hand({
  state,
  owner,
  upsideDown,
  label,
  selection,
  selectable,
  onSelect,
}: {
  state: HoshizoraState;
  owner: PlayerId;
  upsideDown: boolean;
  label: string;
  selection: Selection;
  selectable: boolean;
  onSelect: (piece: string) => void;
}) {
  const counts = new Map<string, number>();
  for (const p of state.hands[owner]) counts.set(p, (counts.get(p) ?? 0) + 1);
  return (
    <div className={"hand" + (state.turn === owner && !state.result ? " active" : "")}>
      <span className="hand-label">{label}の持ち駒</span>
      <div className="hand-pieces">
        {counts.size === 0 && <span className="hand-empty">なし</span>}
        {[...counts].map(([piece, n]) => (
          <button
            key={piece}
            className={"hand-piece" + (selection?.kind === "hand" && selection.piece === piece ? " selected" : "")}
            disabled={!selectable}
            onClick={() => onSelect(piece)}
          >
            <PieceFace id={piece} upsideDown={upsideDown} />
            {n > 1 && <span className="hand-count">×{n}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Board({ state, myPlayer, onAction, disabled, playerLabels }: BoardProps<HoshizoraState, HoshizoraAction>) {
  const [selection, setSelection] = useState<Selection>(null);

  // 自分が後手のときは盤を 180° 回して、自分の駒が手前に見えるようにする
  const flipped = myPlayer === 1;
  const bottom: PlayerId = flipped ? 1 : 0;
  const top: PlayerId = flipped ? 0 : 1;
  // 操作できるプレイヤー：ローカル対戦なら手番側、オンラインなら自分の手番のときだけ
  const actor: PlayerId | null = disabled
    ? null
    : myPlayer === null
      ? state.turn
      : myPlayer === state.turn
        ? state.turn
        : null;

  const targets = useMemo(() => {
    const set = new Set<string>();
    if (!selection || actor === null) return set;
    const list =
      selection.kind === "cell" ? movesFrom(state, selection.pos) : dropTargets(state);
    for (const [r, c] of list) set.add(`${r},${c}`);
    return set;
  }, [selection, state, actor]);

  const rows = [...Array(ROWS).keys()];
  const cols = [...Array(COLS).keys()];
  if (flipped) {
    rows.reverse();
    cols.reverse();
  }

  function tapCell(r: number, c: number) {
    if (actor === null) return;
    const cell = state.board[r][c];
    if (selection && targets.has(`${r},${c}`)) {
      const action: HoshizoraAction =
        selection.kind === "cell"
          ? { type: "move", from: selection.pos, to: [r, c] }
          : { type: "drop", piece: selection.piece, to: [r, c] };
      setSelection(null);
      onAction(action);
      return;
    }
    if (cell && cell.owner === actor) setSelection({ kind: "cell", pos: [r, c] });
    else setSelection(null);
  }

  function tapHand(piece: string) {
    setSelection(selection?.kind === "hand" && selection.piece === piece ? null : { kind: "hand", piece });
  }

  const last = state.lastMove;
  return (
    <div className="hoshizora">
      <Hand
        state={state}
        owner={top}
        upsideDown
        label={playerLabels[top]}
        selection={selection}
        selectable={actor === top}
        onSelect={tapHand}
      />
      <div className="grid" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
        {rows.map((r) =>
          cols.map((c) => {
            const cell = state.board[r][c];
            const key = `${r},${c}`;
            const cls = [
              "square",
              targets.has(key) ? "target" : "",
              selection?.kind === "cell" && selection.pos[0] === r && selection.pos[1] === c ? "selected" : "",
              last && last.to[0] === r && last.to[1] === c ? "last-to" : "",
              last?.from && last.from[0] === r && last.from[1] === c ? "last-from" : "",
              (r === 0 || r === ROWS - 1) ? "goal-row" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button key={key} className={cls} onClick={() => tapCell(r, c)}>
                {cell && <PieceFace id={cell.piece} upsideDown={cell.owner === top} />}
                {targets.has(key) && <span className="dot" />}
              </button>
            );
          }),
        )}
      </div>
      <Hand
        state={state}
        owner={bottom}
        upsideDown={false}
        label={playerLabels[bottom]}
        selection={selection}
        selectable={actor === bottom}
        onSelect={tapHand}
      />
    </div>
  );
}

import { useMemo, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { COLS, movesFrom, dropTargets, pieceDef, ROWS } from "./engine";
import type { Dir, InunekoAction, InunekoState, PlayerId, Pos } from "./types";

type Selection = { kind: "cell"; pos: Pos } | { kind: "hand"; piece: string } | null;

/** 動ける方向の印：駒の中での位置（%）と、外向きの角度（度）。駒の向きが基準 */
const MARKS: Record<Dir, { x: number; y: number; angle: number }> = {
  N: { x: 50, y: 14, angle: 0 },
  NE: { x: 80, y: 27, angle: 45 },
  E: { x: 88, y: 56, angle: 90 },
  SE: { x: 86, y: 87, angle: 135 },
  S: { x: 50, y: 89, angle: 180 },
  SW: { x: 14, y: 87, angle: 225 },
  W: { x: 12, y: 56, angle: 270 },
  NW: { x: 20, y: 27, angle: 315 },
};

function PieceFace({ id, owner, upsideDown }: { id: string; owner: PlayerId; upsideDown: boolean }) {
  const def = pieceDef(id);
  const look = def.looks[owner];
  return (
    <span
      className={`piece piece-p${owner} piece-${id}` + (upsideDown ? " upside-down" : "")}
      role="img"
      aria-label={look.name}
    >
      <span className="piece-body">
        {def.moves.map((d) => (
          <span
            key={d}
            className="piece-mark"
            style={{ left: `${MARKS[d].x}%`, top: `${MARKS[d].y}%`, transform: `translate(-50%, -50%) rotate(${MARKS[d].angle}deg)` }}
          />
        ))}
        <span className="piece-symbol" aria-hidden>{look.symbol}</span>
        <span className="piece-name" aria-hidden>{look.name}</span>
      </span>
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
  state: InunekoState;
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
    <div className={`hand hand-p${owner}` + (upsideDown ? " hand-far" : "") + (state.turn === owner && !state.result ? " active" : "")}>
      <span className="hand-label">{label}の持ち駒</span>
      <div className="hand-pieces">
        {counts.size === 0 && <span className="hand-empty">なし</span>}
        {[...counts].map(([piece, n]) => (
          <button
            key={piece}
            className={"hand-piece" + (selection?.kind === "hand" && selection.piece === piece ? " selected" : "")}
            disabled={!selectable}
            onClick={() => onSelect(piece)}
            aria-pressed={selection?.kind === "hand" && selection.piece === piece}
          >
            {/* 奥側の持ち駒欄は欄ごと逆さにするので、駒自体は回さない */}
            <PieceFace id={piece} owner={owner} upsideDown={false} />
            {n > 1 && <span className="hand-count">×{n}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Board({ state, myPlayer, onAction, disabled, playerLabels }: BoardProps<InunekoState, InunekoAction>) {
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
      const action: InunekoAction =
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
    <div className="inuneko">
      <Hand
        state={state}
        owner={top}
        upsideDown
        label={playerLabels[top]}
        selection={selection}
        selectable={actor === top}
        onSelect={tapHand}
      />
      {/* 盤は残りの高さと幅の両方に収まる大きさにする（スクロールさせない） */}
      <div className="board-area">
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
              r === 0 ? "goal-p0" : "",
              r === ROWS - 1 ? "goal-p1" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button
                key={key}
                className={cls}
                onClick={() => tapCell(r, c)}
                aria-label={
                  `${"ABC"[c]}${r + 1}` +
                  (cell ? ` ${pieceDef(cell.piece).looks[cell.owner].name}（${playerLabels[cell.owner]}）` : " 空き") +
                  (targets.has(key) ? "（ここに指せます）" : "")
                }
              >
                {cell && <PieceFace id={cell.piece} owner={cell.owner} upsideDown={cell.owner === top} />}
                {targets.has(key) && <span className="dot" />}
              </button>
            );
          }),
        )}
      </div>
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

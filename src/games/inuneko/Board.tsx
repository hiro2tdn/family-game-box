import { useMemo, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { COLS, movesFrom, dropTargets, pieceDef, ROWS } from "./engine";
import type { Dir, InunekoAction, InunekoState, PlayerId, Pos } from "./types";

type Selection = { kind: "cell"; pos: Pos } | { kind: "hand"; piece: string } | null;

// icons/ 内の絵（ビルド時に URL へ変換される）
const ICONS = import.meta.glob("./icons/*.svg", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const iconUrl = (file: string | undefined) => (file ? ICONS[`./icons/${file}`] : undefined);

/** 動ける方向の印：駒の中での位置（%）と、外向きの角度（度）。駒の向きが基準 */
const MARKS: Record<Dir, { x: number; y: number; angle: number }> = {
  N: { x: 50, y: 10, angle: 0 },
  NE: { x: 88, y: 12, angle: 45 },
  E: { x: 90, y: 50, angle: 90 },
  SE: { x: 88, y: 88, angle: 135 },
  S: { x: 50, y: 90, angle: 180 },
  SW: { x: 12, y: 88, angle: 225 },
  W: { x: 10, y: 50, angle: 270 },
  NW: { x: 12, y: 12, angle: 315 },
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
        {iconUrl(look.icon) ? (
          <img className="piece-icon" src={iconUrl(look.icon)} alt="" aria-hidden />
        ) : (
          <span className="piece-symbol" aria-hidden>{look.symbol}</span>
        )}
        <span className="piece-name" aria-hidden>{look.name}</span>
      </span>
    </span>
  );
}

function Hand({
  state,
  owner,
  rotate,
  piecesUpsideDown,
  canResign,
  label,
  selection,
  selectable,
  onSelect,
  onResign,
}: {
  state: InunekoState;
  owner: PlayerId;
  /** 欄ごと上下逆さにする（1台を向かい合って使うとき、奥側の人が読めるように） */
  rotate: boolean;
  /** 持ち駒を上下逆さに描く（オンライン対戦で相手の持ち駒を表示するとき） */
  piecesUpsideDown: boolean;
  /** この欄に投了ボタンを出すか（オンライン対戦では自分の欄だけ） */
  canResign: boolean;
  label: string;
  selection: Selection;
  selectable: boolean;
  onSelect: (piece: string) => void;
  onResign: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const counts = new Map<string, number>();
  for (const p of state.hands[owner]) counts.set(p, (counts.get(p) ?? 0) + 1);
  const myTurn = state.turn === owner && !state.result;
  // 手番は両側の持ち駒欄に出す（奥側の欄は逆さなので、向かいの人もそのまま読める）
  return (
    <div className={`hand hand-p${owner}` + (rotate ? " hand-far" : "") + (myTurn ? " active" : state.result ? "" : " waiting")}>
      <span className="hand-label" aria-live={myTurn ? "polite" : undefined}>
        {myTurn ? (
          <>
            <strong>{label}の番</strong>
            <span>{selectable ? "駒をえらんでね" : ""}</span>
          </>
        ) : (
          <strong>{label}</strong>
        )}
      </span>
      <div className="hand-pieces" aria-label={`${label}の持ち駒`}>
        {counts.size === 0 && <span className="hand-empty">持ち駒なし</span>}
        {[...counts].map(([piece, n]) => (
          <button
            key={piece}
            className={"hand-piece" + (selection?.kind === "hand" && selection.piece === piece ? " selected" : "")}
            disabled={!selectable}
            onClick={() => onSelect(piece)}
            aria-pressed={selection?.kind === "hand" && selection.piece === piece}
          >
            {/* 対面で使うときは欄ごと逆さにするので、駒自体は回さない */}
            <PieceFace id={piece} owner={owner} upsideDown={piecesUpsideDown} />
            {n > 1 && <span className="hand-count">×{n}</span>}
          </button>
        ))}
      </div>
      {!state.result && canResign && (
        <div className="hand-resign">
          {confirming ? (
            <>
              <span>投了する？</span>
              <button className="btn btn-danger btn-small" onClick={() => { setConfirming(false); onResign(); }}>はい</button>
              <button className="btn btn-quiet btn-small" onClick={() => setConfirming(false)}>やめる</button>
            </>
          ) : (
            <button className="btn-text" onClick={() => setConfirming(true)}>投了</button>
          )}
        </div>
      )}
    </div>
  );
}

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<InunekoState, InunekoAction>) {
  const [selection, setSelection] = useState<Selection>(null);

  // オンライン対戦で自分が席1（ねこ）のときは盤を 180° 回して、自分の駒が手前に見えるようにする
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
        rotate={myPlayer === null}
        piecesUpsideDown={myPlayer !== null}
        canResign={myPlayer === null || myPlayer === top}
        label={playerLabels[top]}
        selection={selection}
        selectable={actor === top}
        onSelect={tapHand}
        onResign={() => onResign(top)}
      />
      {/* 盤は残りの高さと幅の両方に収まる大きさにする（スクロールさせない） */}
      <div className="board-area">
      <div className="grid" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}>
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
        rotate={false}
        piecesUpsideDown={false}
        canResign={myPlayer === null || myPlayer === bottom}
        label={playerLabels[bottom]}
        selection={selection}
        selectable={actor === bottom}
        onSelect={tapHand}
        onResign={() => onResign(bottom)}
      />
    </div>
  );
}

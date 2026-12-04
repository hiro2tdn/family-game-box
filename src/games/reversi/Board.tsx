import { useMemo, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { countStones, legalMoves, other, SIZE } from "./engine";
import type { PlayerId, ReversiAction, ReversiState } from "./types";

function Stone({ owner, anim }: { owner: PlayerId; anim?: "place" | "flip" }) {
  return <span className={`rv-stone rv-stone-p${owner}` + (anim ? ` rv-${anim}` : "")} aria-hidden />;
}

function Bar({
  state,
  owner,
  label,
  count,
  isMe,
  canResign,
  onResign,
}: {
  state: ReversiState;
  owner: PlayerId;
  label: string;
  count: number;
  /** 自分の欄か（操作の案内を出す） */
  isMe: boolean;
  canResign: boolean;
  onResign: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const myTurn = state.turn === owner && !state.result;
  return (
    <div className={`rv-bar rv-bar-p${owner}` + (myTurn ? " active" : state.result ? "" : " waiting")}>
      <Stone owner={owner} />
      <span className="rv-label" aria-live={myTurn ? "polite" : undefined}>
        {myTurn ? <strong>{label}の番</strong> : <strong>{label}</strong>}
        <span>
          {state.passed === owner
            ? "置けるところがないのでパス"
            : myTurn && isMe
              ? "光っているマスに置けます"
              : ""}
        </span>
      </span>
      <span className="rv-count" aria-label={`${label}の石 ${count}個`}>{count}</span>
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

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ReversiState, ReversiAction>) {
  // 自分の欄を手前（下）に。盤は向きを変えない（黒白どちらから見ても同じ形なので、場所の話がしやすい）
  const bottom: PlayerId = myPlayer === 1 ? 1 : 0;
  const top = other(bottom);
  const actor: PlayerId | null = disabled
    ? null
    : myPlayer === null
      ? state.turn
      : myPlayer === state.turn
        ? state.turn
        : null;

  const targets = useMemo(() => {
    const set = new Set<string>();
    if (actor === null || state.result) return set;
    for (const [r, c] of legalMoves(state.board, actor)) set.add(`${r},${c}`);
    return set;
  }, [state, actor]);

  const flipped = useMemo(() => new Set((state.lastMove?.flipped ?? []).map(([r, c]) => `${r},${c}`)), [state.lastMove]);
  const counts = countStones(state.board);
  const last = state.lastMove?.to;
  const idx = [...Array(SIZE).keys()];

  return (
    <div className="reversi">
      <Bar
        state={state}
        owner={top}
        label={playerLabels[top]}
        count={counts[top]}
        isMe={myPlayer === null || myPlayer === top}
        canResign={myPlayer === null || myPlayer === top}
        onResign={() => onResign(top)}
      />
      <div className="board-area">
        <div className="rv-grid" style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))` }}>
          {idx.map((r) =>
            idx.map((c) => {
              const key = `${r},${c}`;
              const s = state.board[r][c];
              const isLast = !!last && last[0] === r && last[1] === c;
              const canPlace = targets.has(key);
              return (
                <button
                  key={key}
                  className={"rv-square" + (canPlace ? " target" : "") + (isLast ? " last" : "")}
                  disabled={!canPlace}
                  onClick={() => canPlace && onAction({ type: "place", to: [r, c] })}
                  aria-label={
                    `${"ABCDEFGH"[c]}${r + 1}` +
                    (s === null ? " 空き" : ` ${playerLabels[s]}`) +
                    (canPlace ? "（ここに置けます）" : "")
                  }
                >
                  {s !== null && (
                    // 色が変わったら作り直して、裏返る動きを最初から再生する
                    <Stone key={s} owner={s} anim={isLast ? "place" : flipped.has(key) ? "flip" : undefined} />
                  )}
                  {canPlace && <span className="rv-hint" />}
                </button>
              );
            }),
          )}
        </div>
      </div>
      <Bar
        state={state}
        owner={bottom}
        label={playerLabels[bottom]}
        count={counts[bottom]}
        isMe={myPlayer === null || myPlayer === bottom}
        canResign={myPlayer === null || myPlayer === bottom}
        onResign={() => onResign(bottom)}
      />
    </div>
  );
}

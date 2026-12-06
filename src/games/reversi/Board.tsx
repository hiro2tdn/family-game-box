import { useMemo } from "react";
import type { BoardProps } from "../../platform/types";
import { PlayerChips, PlayerInfo } from "../../platform/ui/PlayerPanel";
import { countStones, legalMoves, SIZE } from "./engine";
import type { PlayerId, ReversiAction, ReversiState } from "./types";
import "./style.css";

function Stone({ owner, anim }: { owner: PlayerId; anim?: "place" | "flip" }) {
  return <span className={`rv-stone rv-stone-p${owner}` + (anim ? ` rv-${anim}` : "")} aria-hidden />;
}

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ReversiState, ReversiAction>) {
  // 盤は向きを変えない（黒白どちらから見ても同じ形なので、場所の話がしやすい）。遊ぶ人の欄は盤の下（共通の PlayerInfo）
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
      <PlayerChips
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={state.result ? -1 : state.turn}
        scores={counts}
        unit="個"
        notes={[0, 1].map((p) => (state.passed === p ? "置けないのでパス" : undefined))}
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
      <PlayerInfo
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={state.result ? -1 : state.turn}
        scores={counts}
        unit="個"
        notes={[0, 1].map((p) => (state.passed === p ? "置けないのでパス" : undefined))}
        hint="光っているマスに置けます"
        canResign={!disabled && myPlayer !== null && !state.result}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      />
    </div>
  );
}

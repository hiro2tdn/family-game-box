import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { facingMe } from "../../platform/kit/grid";
import { GameFrame } from "../../platform/ui/GameFrame";
import { canPlace, cellsAt, cornerOf, isOver, orient, PIECES, scoresOf, startsFar, type BlocksAction, type BlocksState } from "./rules";
import "./style.css";

/** ブロックの小さな絵 */
function Mini({ piece, o, seat, turned }: { piece: number; o: number; seat: number; turned: boolean }) {
  const cells = orient(piece, o);
  return (
    <svg viewBox="0 0 5 5" className={`bk-mini seat-c${seat}` + (turned ? " is-turned" : "")} aria-hidden>
      {cells.map(([r, c], k) => {
        const h = Math.max(...cells.map(([rr]) => rr)) + 1;
        const w = Math.max(...cells.map(([, cc]) => cc)) + 1;
        return <rect key={k} x={c + (5 - w) / 2 + 0.06} y={r + (5 - h) / 2 + 0.06} width="0.88" height="0.88" rx="0.15" />;
      })}
    </svg>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<BlocksState, BlocksAction>) {
  const over = isOver(s);
  const myTurn = !disabled && !over && myPlayer !== null && s.turn === myPlayer;
  const me = myPlayer ?? 0;
  const [pick, setPick] = useState<{ piece: number; o: number; at: number | null; key: number } | null>(null);
  const cur = pick && pick.key === s.moves && s.left[me].includes(pick.piece) ? pick : null;
  const preview = cur && cur.at !== null ? cellsAt(s.size, cur.piece, cur.o, cur.at) : null;
  const ok = !!preview && myTurn && canPlace(s, me, preview);
  const n = s.size;
  // 自分の角がいつも手前（下）に来るように、奥の席は盤を180度回す（ブロックの絵も同じ向きに回す）
  const turned = startsFar(me, s.players);
  const real = facingMe(turned ? 1 : 0, n * n);
  const lastCells = new Set(s.last?.cells ?? []);
  const set = (p: Partial<{ piece: number; o: number; at: number | null }>) =>
    setPick({ piece: cur?.piece ?? p.piece ?? 0, o: cur?.o ?? 0, at: cur?.at ?? null, key: s.moves, ...p });

  return (
    <GameFrame
      className="blocks"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={over ? -1 : s.turn}
      scores={scoresOf(s)}
      unit="マス"
      notes={s.out.map((o, i) => (o && !over ? "終わり" : `残り${s.left[i].length}個`))}
      hint={!myTurn ? (s.out[me] && !over ? "もう置けません" : "") : !cur ? "置くブロックを選んでね" : cur.at === null ? "置くマスをタップ" : ok ? "「置く」で決定" : "そこには置けません"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="bk-board" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }} aria-label="盤">
        {s.board.map((_, k) => {
          const i = real(k);
          const v = s.board[i];
          const inPrev = preview?.includes(i);
          const corner = [0, 1, 2, 3].slice(0, s.players).find((p) => cornerOf(n, p, s.players) === i);
          return (
            <button
              key={i}
              type="button"
              className={
                "bk-cell" +
                (v >= 0 ? ` seat-c${v} is-filled` : corner !== undefined ? ` seat-c${corner} is-corner` : "") +
                (inPrev ? (ok ? " is-prev" : " is-bad") : "") +
                (lastCells.has(i) ? " is-last" : "")
              }
              disabled={!myTurn || !cur}
              onClick={() => set({ at: i })}
              aria-label={v >= 0 ? `${playerLabels[v]}のマス` : "空きマス"}
            />
          );
        })}
      </div>
      <div className="bk-tools">
        <button type="button" className="kit-btn" disabled={!myTurn || !cur} onClick={() => cur && set({ o: (cur.o & 4) | ((cur.o + 1) % 4) })}>
          回す
        </button>
        <button type="button" className="kit-btn" disabled={!myTurn || !cur} onClick={() => cur && set({ o: cur.o ^ 4 })}>
          裏返す
        </button>
        <button
          type="button"
          className="kit-btn is-primary"
          disabled={!ok}
          onClick={() => {
            if (!cur || cur.at === null) return;
            onAction({ type: "place", piece: cur.piece, o: cur.o, at: cur.at });
            setPick(null);
          }}
        >
          置く
        </button>
      </div>
      <div className="bk-tray" aria-label="自分のブロック">
        {PIECES.map((_, p) => {
          const has = s.left[me].includes(p);
          return (
            <button
              key={p}
              type="button"
              className={"bk-piece" + (cur?.piece === p ? " is-picked" : "") + (has ? "" : " is-used")}
              disabled={!myTurn || !has}
              onClick={() => setPick({ piece: p, o: cur?.piece === p ? cur.o : 0, at: cur?.at ?? null, key: s.moves })}
              aria-label={`${PIECES[p].length}マスのブロック`}
            >
              <Mini piece={p} o={cur?.piece === p ? cur.o : 0} seat={me} turned={turned} />
            </button>
          );
        })}
      </div>
    </GameFrame>
  );
}

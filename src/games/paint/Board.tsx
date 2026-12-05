import type { CSSProperties } from "react";
import type { BoardProps } from "../../platform/types";
import { MyBar, PlayerChips } from "../../platform/ui/PlayerPanel";
import { choices, gainOf, getTurn, PAINTS, scoresOf, type PaintAction, type PaintState } from "./engine";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<PaintState, PaintAction>) {
  const { cols, rows, colors, owner, cur, home, last } = state;
  const turn = getTurn(state);
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const scores = scoresOf(state);
  const can = myPlayer !== null ? choices(state, myPlayer) : [];

  /** 陣地のさかいめに線を引く（となりと持ち主がちがう辺） */
  const edges = (i: number): string => {
    const o = owner[i];
    if (o < 0) return "none";
    const r = Math.floor(i / cols);
    const c = i % cols;
    const w = "3px";
    const list: string[] = [];
    if (r === 0 || owner[i - cols] !== o) list.push(`inset 0 ${w} 0 var(--ink)`);
    if (r === rows - 1 || owner[i + cols] !== o) list.push(`inset 0 -${w} 0 var(--ink)`);
    if (c === 0 || owner[i - 1] !== o) list.push(`inset ${w} 0 0 var(--ink)`);
    if (c === cols - 1 || owner[i + 1] !== o) list.push(`inset -${w} 0 0 var(--ink)`);
    return list.length ? list.join(",") : "none";
  };

  return (
    <div className="paint">
      <PlayerChips labels={playerLabels} myPlayer={myPlayer} turn={turn} scores={scores} unit="マス" />
      <div className="board-area">
        <div
          className="pt-board"
          style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, width: `min(100cqw, 100cqh * ${cols / rows})`, aspectRatio: `${cols} / ${rows}` }}
          role="img"
          aria-label="陣地の盤"
        >
          {colors.map((c, i) => {
            const o = owner[i];
            const homeOf = home.indexOf(i);
            return (
              <span
                key={i}
                className={"pt-cell" + (o >= 0 ? " is-own" : "") + (o >= 0 && last?.player === o ? " is-new" : "")}
                style={{ background: PAINTS[c].color, boxShadow: edges(i) } as CSSProperties}
              >
                {homeOf >= 0 && <span className={`pt-home seat-c${homeOf}`}>{[...(playerLabels[homeOf] ?? "")][0]}</span>}
              </span>
            );
          })}
        </div>
      </div>
      <div className="pt-colors" role="group" aria-label="ぬる色">
        {PAINTS.map((p, c) => {
          const by = cur.indexOf(c);
          const ok = myTurn && can.includes(c);
          return (
            <button
              key={c}
              className="pt-color"
              style={{ background: p.color }}
              disabled={!ok}
              onClick={() => ok && onAction({ type: "paint", color: c })}
              aria-label={`${p.name}にぬる` + (by >= 0 ? `（${playerLabels[by]}の色なのでえらべません）` : ok ? `（${gainOf(state, myPlayer!, c)}マス広がる）` : "")}
            >
              {by >= 0 ? <span className={`pt-taken seat-c${by}`}>{[...(playerLabels[by] ?? "")][0]}</span> : ok ? <span className="pt-gain">+{gainOf(state, myPlayer!, c)}</span> : null}
            </button>
          );
        })}
      </div>
      <MyBar
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={turn}
        scores={scores}
        unit="マス"
        hint="色をえらぶと、陣地がその色になって広がるよ"
        canResign={!disabled && !state.over}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      />
    </div>
  );
}

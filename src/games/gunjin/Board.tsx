import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { campOf, COLS, GATES, hqOf, isBlocked, KINDS, ROWS, targetsOf, type GunjinAction, type GunjinState } from "./rules";
import "./style.css";

const WORD = { win: "勝ち", lose: "負け", both: "相打ち" } as const;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<GunjinState, GunjinAction>) {
  const me = myPlayer ?? 0;
  const flip = me === 1;
  const [sel, setSel] = useState<number | null>(null);
  const myTurn = !disabled && myPlayer !== null && !s.over && !s.setup && s.turn === me;
  const arranging = !disabled && myPlayer !== null && s.setup && !s.ready[me];
  const camp = new Set(campOf(me));
  const picked = sel !== null && s.cells[sel]?.seat === me ? sel : null;
  const targets = new Set(myTurn && picked !== null ? targetsOf(s, picked) : []);
  const last = s.last;
  const tap = (i: number) => {
    if (arranging) {
      if (!camp.has(i)) return;
      if (picked === null) setSel(i);
      else {
        setSel(null);
        if (picked !== i) onAction({ type: "swap", a: picked, b: i });
      }
      return;
    }
    if (!myTurn) return;
    if (targets.has(i) && picked !== null) {
      setSel(null);
      onAction({ type: "move", from: picked, to: i });
    } else setSel(s.cells[i]?.seat === me && targetsOf(s, i).length ? i : null);
  };
  const message = s.setup
    ? s.ready[me]
      ? "相手が並べ終わるのを待っています"
      : "2つの駒を続けてタッチすると入れかわります"
    : !last
      ? `${playerLabels[s.turn]}から始めます`
      : last.battle === null
        ? `${playerLabels[last.seat]}が駒を動かしました`
        : last.seat === me
          ? `自分の${KINDS[last.att]}が攻めて${WORD[last.battle]}`
          : `相手が攻めてきて、自分の${KINDS[last.def ?? 0]}が${WORD[last.battle === "win" ? "lose" : last.battle === "lose" ? "win" : "both"]}`;
  const counts = [0, 1].map((p) => s.cells.filter((c) => c?.seat === p).length);
  return (
    <GameFrame
      className="gunjin"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={s.over || s.setup ? -1 : s.turn}
      actors={s.setup ? [0, 1].filter((i) => !s.ready[i]) : undefined}
      scores={counts}
      unit="個"
      notes={s.setup ? s.ready.map((r) => (r ? "並べ終わった" : "並べている")) : undefined}
      hint={s.setup ? "駒を並べてね" : picked === null ? "動かす駒を選んでね" : "行き先を選んでね"}
      canResign={!disabled && !s.over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {message}
      </p>
      <div className="gj-board" style={{ "--cols": COLS, "--rows": ROWS } as React.CSSProperties}>
        {s.cells.map((p, i) => {
          if (isBlocked(i)) return null;
          const r = Math.floor(i / COLS);
          const c = i % COLS;
          const dr = flip ? ROWS - 1 - r : r;
          const dc = flip ? COLS - 1 - c : c;
          const hq = i === hqOf(0) || i === hqOf(1);
          const col = hq ? `${(flip ? dc - 1 : dc) + 1} / span 2` : `${dc + 1}`;
          const shown = p && (p.seat === me || s.over);
          const can = arranging ? camp.has(i) : myTurn && (targets.has(i) || (p?.seat === me && targetsOf(s, i).length > 0));
          return (
            <button
              key={i}
              type="button"
              className={
                "gj-cell" +
                (hq ? " is-hq" : "") +
                (dr === ROWS / 2 - 1 ? " is-front" : "") +
                (can ? " can" : "") +
                (picked === i ? " is-picked" : "") +
                (targets.has(i) ? " is-target" : "") +
                (last && (last.to === i || last.from === i) ? " is-last" : "")
              }
              style={{ gridRow: dr + 1, gridColumn: col }}
              disabled={!can}
              onClick={() => tap(i)}
              aria-label={p ? (shown ? KINDS[p.kind] : "相手の駒") : hq ? "司令部" : "空き"}
            >
              {p ? <span className={`gj-piece seat-c${p.seat}` + (shown ? (KINDS[p.kind].length > 2 ? " is-long" : "") : " is-hidden")}>{shown ? KINDS[p.kind] : ""}</span> : hq ? <span className="gj-hq">司令部</span> : null}
            </button>
          );
        })}
        <div className="gj-river" aria-hidden="true">
          {Array.from({ length: COLS }, (_, c) => (
            <span key={c} className={GATES.includes(c) ? "is-gate" : undefined} />
          ))}
        </div>
      </div>
      <div className="kit-row" style={{ visibility: arranging ? "visible" : "hidden" }}>
        <button type="button" className="kit-btn is-primary" style={{ minWidth: 200 }} onClick={() => onAction({ type: "ready" })}>
          並べ終わった
        </button>
      </div>
    </GameFrame>
  );
}

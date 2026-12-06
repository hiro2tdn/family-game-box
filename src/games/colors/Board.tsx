import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { canFlip, COLOR_NAMES, COLORS, placeRows, ROW_MAX, scoreOf, STAR, takeableRows, type ColorsAction, type ColorsState } from "./rules";

function Card({ c, size = 34 }: { c: number | null; size?: number }) {
  if (c === null) return <span style={{ width: size, height: size * 1.35, borderRadius: 6, border: "2px dashed #c9c2a9", display: "inline-block" }} />;
  return (
    <span style={{ width: size, height: size * 1.35, borderRadius: 6, border: "2px solid #26324f", background: c === STAR ? "#fff8d6" : COLORS[c], display: "inline-grid", placeItems: "center", color: "#26324f", fontWeight: 700 }} aria-label={c === STAR ? "星" : COLOR_NAMES[c]}>
      {c === STAR ? "★" : ""}
    </span>
  );
}

export function Board(props: BoardProps<ColorsState, ColorsAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.over ? -1 : s.turn);
  const places = myTurn ? placeRows(s) : [];
  const takes = myTurn ? takeableRows(s) : [];
  const me = props.myPlayer;
  return (
    <GameFrame className="colors" {...frame} scores={s.collected.map(scoreOf)} unit="点" notes={s.done.map((d) => (d && !s.over ? "お休み" : undefined))} hint={s.drawn >= 0 ? "並べる列を選んでね" : "めくるか、列を取るか"}>
      <p className="kit-sub">山札 {s.deck.length}枚{s.log ? `　${s.log}` : ""}</p>
      <div className="kit-table-area" style={{ display: "grid", gap: 6, width: "min(100cqw, 340px)" }}>
        {s.rows.map((r, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ display: "flex", gap: 4, flex: 1, opacity: s.takenBy[i] >= 0 ? 0.35 : 1 }}>
              {Array.from({ length: ROW_MAX }, (_x, k) => <Card key={k} c={r[k] ?? null} />)}
            </div>
            {places.includes(i) && (
              <button type="button" className="kit-btn is-primary" onClick={() => props.onAction({ type: "place", row: i })}>
                ここへ
              </button>
            )}
            {takes.includes(i) && (
              <button type="button" className="kit-btn" onClick={() => props.onAction({ type: "take", row: i })}>
                取る
              </button>
            )}
            {s.takenBy[i] >= 0 && <span className="kit-sub" style={{ color: "#e8f3ea" }}>{props.playerLabels[s.takenBy[i]]}</span>}
          </div>
        ))}
      </div>
      <div className="kit-row" style={{ alignItems: "center" }}>
        {s.drawn >= 0 ? (
          <>
            <span className="kit-sub">めくったカード</span>
            <Card c={s.drawn} size={40} />
          </>
        ) : (
          <button type="button" className="kit-btn is-primary" disabled={!myTurn || !canFlip(s)} onClick={() => props.onAction({ type: "flip" })}>
            めくる
          </button>
        )}
      </div>
      {me !== null && (
        <div className="kit-panel" style={{ display: "flex", flexWrap: "wrap", gap: 2, maxWidth: 340 }}>
          <span className="kit-sub" style={{ width: "100%" }}>{props.playerLabels[me]}の集めたカード</span>
          {[...s.collected[me]].sort().map((c, k) => <Card key={k} c={c} size={18} />)}
        </div>
      )}
    </GameFrame>
  );
}

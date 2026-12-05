import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { FLOWER_NAMES, FLOWERS, G, isOver, POND, scoreOf, type GardenAction, type GardenState } from "./rules";

function Tile({ t, size = "80%" }: { t: number; size?: string | number }) {
  if (t < 0) return null;
  if (t === POND)
    return (
      <svg viewBox="0 0 40 40" width={size} height={size} aria-label="いけ">
        <ellipse cx="20" cy="22" rx="16" ry="12" fill="#7cc0e8" stroke="#26324f" strokeWidth="2" />
        <path d="M12 22 q4 -3 8 0 q4 3 8 0" stroke="#fff" strokeWidth="1.5" fill="none" />
      </svg>
    );
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-label={`${FLOWER_NAMES[t]}の花`}>
      {[0, 72, 144, 216, 288].map((r) => (
        <ellipse key={r} cx="20" cy="11" rx="6" ry="9" fill={FLOWERS[t]} stroke="#26324f" strokeWidth="1.5" transform={`rotate(${r} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="5" fill="#fff8d6" stroke="#26324f" strokeWidth="1.5" />
    </svg>
  );
}

export function Board(props: BoardProps<GardenState, GardenAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  const me = props.myPlayer;
  const [tile, setTile] = useState<number | null>(null);
  const others = s.gardens.map((_g, i) => i).filter((i) => i !== me);
  return (
    <GameFrame className="garden" {...frame} scores={s.gardens.map(scoreOf)} unit="点" hint={tile === null ? "まん中からタイルをえらんでね" : "にわのおくところをタッチ"}>
      <div className="kit-row" style={{ gap: 8 }}>
        {others.map((i) => (
          <div key={i} className={`seat-c${i}`} style={{ display: "grid", gridTemplateColumns: `repeat(${G.cols}, 16px)`, gap: 1, padding: 2, borderRadius: 4, background: "var(--seat)" }}>
            {s.gardens[i].map((t, k) => (
              <span key={k} style={{ width: 16, height: 16, background: "#f3efe2", display: "grid", placeItems: "center", outline: s.last?.seat === i && s.last.at === k ? "2px solid #d4463c" : undefined }}>
                <Tile t={t} size={14} />
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="kit-table-area" style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 6, padding: "8px 10px" }}>
        {s.market.map((t, k) => (
          <button key={k} type="button" className={"kit-btn" + (tile === k ? " is-selected" : "")} style={{ width: 52, height: 52, padding: 2, minWidth: 0 }} disabled={!myTurn} onClick={() => setTile(k)}>
            <Tile t={t} size={40} />
          </button>
        ))}
        <span className="kit-sub" style={{ color: "#e8f3ea" }}>のこり{s.bag.length}</span>
      </div>
      {me !== null && (
        <GridBoard
          cols={G.cols}
          rows={G.rows}
          fit="40cqh"
          className="garden-mine"
          cell={(i) => ({
            can: myTurn && tile !== null && s.gardens[me][i] === -1,
            className: s.last?.seat === me && s.last.at === i ? "is-last" : "",
            content: <Tile t={s.gardens[me][i]} />,
          })}
          onCell={(at) => {
            if (tile === null) return;
            props.onAction({ type: "place", tile, at });
            setTile(null);
          }}
        />
      )}
    </GameFrame>
  );
}

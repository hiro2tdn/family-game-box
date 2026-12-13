import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { endsOf, fits, playableOf, TILES, type DominoesAction, type DominoesState, type Side } from "./rules";
import "./style.css";

/** 目の並び（3×3 の位置。0〜8） */
const PIPS: number[][] = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

/** 牌の絵（横向き。左の目・右の目） */
export function Tile({ a, b, w }: { a: number; b: number; w: number }) {
  const half = (n: number, x0: number) =>
    PIPS[n].map((k) => <circle key={`${x0}-${k}`} cx={x0 + 5 + (k % 3) * 5} cy={5 + Math.floor(k / 3) * 5} r={1.5} fill="#26324f" />);
  return (
    <svg className="dm-tile" width={w} height={w / 2} viewBox="0 0 40 20" aria-hidden>
      <rect x={0.75} y={0.75} width={38.5} height={18.5} rx={3} fill="#fffaf0" stroke="#26324f" strokeWidth={1.5} />
      <line x1={20} y1={3} x2={20} y2={17} stroke="#26324f" strokeWidth={1} />
      {half(a, 0)}
      {half(b, 20)}
    </svg>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<DominoesState, DominoesAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, s.over ? -1 : s.turn);
  const [sel, setSel] = useState<number | null>(null);
  const hand = myPlayer !== null ? [...s.hands[myPlayer]].sort((x, y) => x - y) : [];
  const can = new Set(myTurn && myPlayer !== null ? playableOf(s, myPlayer) : []);
  const picked = sel !== null && can.has(sel) ? sel : null;
  const ends = endsOf(s);
  const stuck = myTurn && can.size === 0;
  const last = s.last;
  const play = (side: Side) => {
    if (picked === null) return;
    setSel(null);
    onAction({ type: "play", tile: picked, side });
  };
  return (
    <GameFrame
      className="dominoes"
      {...frame}
      notes={s.hands.map((h) => `残り ${h.length}枚`)}
      hint={stuck ? (s.stock.length ? "山から引いてね" : "出せないのでパス") : ends ? "牌とはしを選んでね" : "最初の牌を選んでね"}
    >
      <p className="kit-msg" aria-live="polite">
        {!last ? "最初の人は好きな牌を置きます" : last.kind === "draw" ? `${playerLabels[last.seat]}が山から引きました` : last.kind === "pass" ? `${playerLabels[last.seat]}はパス` : `${playerLabels[last.seat]}がつなぎました`}
      </p>
      <div className="kit-table-area dm-line">
        <p className="kit-sub">{ends ? `はし：左 ${ends[0]}・右 ${ends[1]}　山 ${s.stock.length}枚` : `山 ${s.stock.length}枚`}</p>
        <div className="dm-chain">
          {s.line.map((x, i) => (
            <span key={x.tile} className={i === 0 || i === s.line.length - 1 ? "is-end" : ""}>
              <Tile a={x.pips[0]} b={x.pips[1]} w={36} />
            </span>
          ))}
        </div>
      </div>
      <div className="kit-row" style={{ visibility: myTurn ? "visible" : "hidden" }}>
        {stuck ? (
          <button type="button" className="kit-btn is-primary" style={{ minWidth: 248 }} onClick={() => onAction(s.stock.length ? { type: "draw" } : { type: "pass" })}>
            {s.stock.length ? "山から1枚引く" : "パス"}
          </button>
        ) : (
          <>
            <button type="button" className="kit-btn is-primary" style={{ minWidth: 120 }} disabled={picked === null || !fits(s, picked, "left")} onClick={() => play("left")}>
              {ends ? "← 左につなぐ" : "置く"}
            </button>
            <button type="button" className="kit-btn is-primary" style={{ minWidth: 120, visibility: ends ? "visible" : "hidden" }} disabled={picked === null || !fits(s, picked, "right")} onClick={() => play("right")}>
              右につなぐ →
            </button>
          </>
        )}
      </div>
      <div className="dm-hand">
        {hand.map((t) => (
          <button
            key={t}
            type="button"
            className={"dm-mine" + (can.has(t) ? " can" : "") + (picked === t ? " is-picked" : "")}
            disabled={!can.has(t)}
            onClick={() => setSel(picked === t ? null : t)}
            aria-label={`${TILES[t][0]}と${TILES[t][1]}の牌`}
          >
            <Tile a={TILES[t][0]} b={TILES[t][1]} w={64} />
          </button>
        ))}
      </div>
    </GameFrame>
  );
}

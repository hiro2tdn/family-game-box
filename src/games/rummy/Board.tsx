import { useState } from "react";
import { cardOf } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { HAND, isMeld, type RummyAction, type RummyState } from "./rules";

export function Board(props: BoardProps<RummyState, RummyAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.over ? -1 : s.turn);
  const me = props.myPlayer;
  const [sel, setSel] = useState<number[]>([]);
  const hand = me !== null ? s.hands[me] : [];
  const picked = sel.filter((i) => hand.includes(i));
  const play = myTurn && s.phase === "play";
  const top = s.discard[s.discard.length - 1];
  return (
    <GameFrame className="rummy" {...frame} scores={s.hands.map((h) => h.length)} unit="枚" hint={s.phase === "draw" ? "山札かすて札から引いてね" : "組を出すか、1枚すてる"}>
      <div className="kit-table-area" style={{ width: "min(100cqw, 340px)" }}>
        <div className="kit-row" style={{ gap: 12, alignItems: "center" }}>
          <button type="button" className="kit-btn" style={{ minWidth: 120 }} disabled={!myTurn || s.phase !== "draw"} onClick={() => props.onAction({ type: "draw", from: "stock" })}>
            山札（{s.stock.length}）
          </button>
          {top !== undefined ? (
            <PlayingCard card={cardOf(top)} small can={myTurn && s.phase === "draw"} onClick={myTurn && s.phase === "draw" ? () => props.onAction({ type: "draw", from: "discard" }) : undefined} />
          ) : (
            <PlayingCard card={null} small label="捨て札" />
          )}
        </div>
        {/* 出した組：席ごとに1行（まだ出していない席の行も場所を取っておき、出しても台の大きさが変わらない。長くなったら横にスクロール） */}
        <div style={{ display: "grid", gridTemplateRows: `repeat(${s.melds.length}, 18px)`, gap: 2, marginTop: 6, width: "100%" }}>
          {s.melds.map((ms, i) => (
            <div key={i} className={`seat-c${i}`} style={{ display: "flex", gap: 4, alignItems: "center", overflowX: "auto", whiteSpace: "nowrap", visibility: ms.length ? "visible" : "hidden" }}>
              <span className="seat-dot" style={{ display: "inline-block", flex: "none", width: 9, height: 9 }} />
              {ms.map((m, k) => (
                <span key={k} style={{ flex: "none", background: "#fff", color: "var(--ink)", borderRadius: 4, padding: "0 4px", fontSize: "0.72rem", fontWeight: 700 }}>
                  {m.map((id) => cardOf(id).rank).join("・")}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      {me !== null && (
        <CardRow most={HAND + 1} ids={hand} cardOf={(id) => cardOf(id)} can={() => play} picked={picked} onPick={(id) => setSel(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])} />
      )}
      {play && (
        <div className="kit-row">
          <button type="button" className="kit-btn is-primary" disabled={!isMeld(picked)} onClick={() => { props.onAction({ type: "meld", ids: picked }); setSel([]); }}>
            出す
          </button>
          <button type="button" className="kit-btn" disabled={picked.length !== 1 || (picked[0] === s.tookDiscard && hand.length > 1)} onClick={() => { props.onAction({ type: "discard", id: picked[0] }); setSel([]); }}>
            捨てる
          </button>
        </div>
      )}
    </GameFrame>
  );
}

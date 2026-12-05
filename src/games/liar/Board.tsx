import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { higher, isOver, total, type LiarAction, type LiarState } from "./rules";

export function Board(props: BoardProps<LiarState, LiarAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  const me = props.myPlayer;
  const min = s.bid ? s.bid.count : 1;
  const [count, setCount] = useState(min);
  const [face, setFace] = useState(s.bid ? Math.min(6, s.bid.face + 1) : 3);
  const c = Math.max(count, min);
  const ok = higher({ count: c, face }, s.bid);
  const r = s.reveal;
  return (
    <GameFrame className="liar" {...frame} scores={s.dice.map((d) => d.length)} unit="こ" hint="言うか、「うそだ！」か">
      {r && (
        <div className="kit-panel" style={{ fontSize: "0.8rem", width: "min(100cqw, 340px)" }}>
          <p className="kit-sub">
            前の回：{props.playerLabels[r.bidder]}「{r.bid.face}の目が{r.bid.count}こ以上」→ {props.playerLabels[r.caller]}「うそだ！」
          </p>
          <p>
            本当は {r.actual}こ。{props.playerLabels[r.loser]}のサイコロが1つへった
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
            {r.dice.flat().map((d, k) => (
              <Die key={k} value={d} size={18} held={d === r.bid.face} />
            ))}
          </div>
        </div>
      )}
      <p className="kit-lead">{s.bid ? `${props.playerLabels[s.bidder]}：「${s.bid.face}の目が ${s.bid.count}こ以上」` : "まだだれも言っていません"}</p>
      <p className="kit-sub">サイコロはぜんぶで {total(s)}こ</p>
      {me !== null && s.dice[me]?.length > 0 && (
        <div className="kit-row" style={{ gap: 6 }}>
          <span className="kit-sub">あなたの目</span>
          {s.dice[me].map((d, k) => (
            <Die key={k} value={d} size={36} />
          ))}
        </div>
      )}
      {myTurn && (
        <div className="kit-panel" style={{ display: "grid", gap: 6, width: "min(100cqw, 340px)" }}>
          <div className="kit-row" style={{ gap: 4 }}>
            {[1, 2, 3, 4, 5, 6].map((f) => (
              <button key={f} type="button" className={"kit-btn" + (f === face ? " is-selected" : "")} style={{ padding: 2, minWidth: 0 }} onClick={() => setFace(f)}>
                <Die value={f} size={30} />
              </button>
            ))}
          </div>
          <div className="kit-row" style={{ gap: 8, alignItems: "center" }}>
            <button type="button" className="kit-btn" onClick={() => setCount(Math.max(min, c - 1))}>
              −
            </button>
            <span className="kit-big" style={{ fontSize: "1.6rem" }}>{c}こ以上</span>
            <button type="button" className="kit-btn" onClick={() => setCount(Math.min(total(s), c + 1))}>
              ＋
            </button>
          </div>
          <div className="kit-row">
            <button type="button" className="kit-btn is-primary" disabled={!ok} onClick={() => props.onAction({ type: "bid", count: c, face })}>
              言う
            </button>
            <button type="button" className="kit-btn" disabled={!s.bid} onClick={() => props.onAction({ type: "call" })}>
              うそだ！
            </button>
          </div>
        </div>
      )}
    </GameFrame>
  );
}

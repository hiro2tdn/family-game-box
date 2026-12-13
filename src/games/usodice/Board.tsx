import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { higher, isOver, minCount, START_DICE, totalDice, type Bid, type UsoAction, type UsoState } from "./rules";
import "./style.css";

/** 前の宣言より大きい、一番小さい宣言（2〜6 で） */
const minBid = (b: Bid | null): Bid => (!b ? { count: 1, face: 2 } : b.face > 1 && b.face < 6 ? { count: b.count, face: b.face + 1 } : { count: minCount(2, b), face: 2 });

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<UsoState, UsoAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(s) ? -1 : s.turn);
  const [pick, setPick] = useState<Bid>(minBid(s.bid));
  useEffect(() => setPick(minBid(s.bid)), [s.bid, s.round]);
  const ok = higher(pick, s.bid) && pick.count <= totalDice(s);
  const last = s.last;
  const setCount = (count: number) => setPick({ ...pick, count: Math.max(1, Math.min(totalDice(s), count)) });
  return (
    <GameFrame
      className="usodice"
      {...frame}
      scores={s.counts}
      unit="個"
      hint={s.bid ? "もっと大きく宣言するか「うそ！」" : "宣言してね"}
    >
      <div className="ud-reveal" aria-live="polite">
        {last ? (
          <>
            <p className="kit-msg">
              {playerLabels[last.caller]}「うそ！」→ {last.bid.face} は {last.actual}個{last.bid.face !== 1 ? "（1 もふくむ）" : ""}（宣言 {last.bid.count}個）。{playerLabels[last.loser]}のサイコロが1個へった
            </p>
            <div className="ud-all">
              {last.dice.map((d, p) => (
                <span key={p} className={`ud-hand seat-c${p}`}>
                  {Array.from({ length: START_DICE }, (_, i) => (
                    <span key={i} className="ud-mini">
                      {d[i] ? <Die value={d[i]} size={14} held={d[i] === last.bid.face || (last.bid.face !== 1 && d[i] === 1)} /> : null}
                    </span>
                  ))}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="kit-msg">自分の目だけ見て、宣言しよう</p>
        )}
      </div>
      <div className="kit-table-area ud-table">
        <p className="kit-sub">全部で {totalDice(s)}個</p>
        <p className="ud-bid">
          {s.bid ? (
            <>
              {playerLabels[s.bid.seat]}「<Die value={s.bid.face} size={30} /> が <strong>{s.bid.count}</strong>個以上」
            </>
          ) : (
            "まだ宣言なし"
          )}
        </p>
      </div>
      {myPlayer !== null && (
        <div className="ud-mine">
          <span className="kit-sub">自分のサイコロ（自分にしか見えない）</span>
          <div className="kit-row">
            {Array.from({ length: START_DICE }, (_, i) => (
              <span key={i} className="ud-slot">
                {s.dice[myPlayer][i] ? <Die value={s.dice[myPlayer][i]} size={44} /> : null}
              </span>
            ))}
          </div>
        </div>
      )}
      <div className={"ud-pad" + (myTurn ? "" : " is-off")} aria-hidden={!myTurn}>
        <div className="kit-row">
          {[1, 2, 3, 4, 5, 6].map((f) => (
            <button key={f} type="button" className={"kit-btn ud-face" + (pick.face === f ? " is-selected" : "")} disabled={!myTurn || (f === 1 && !s.bid)} onClick={() => setPick({ face: f, count: Math.min(totalDice(s), Math.max(pick.count, minCount(f, s.bid))) })}>
              <Die value={f} size={30} />
            </button>
          ))}
        </div>
        <div className="kit-row">
          <button type="button" className="kit-btn" disabled={!myTurn || pick.count <= 1} onClick={() => setCount(pick.count - 1)} aria-label="へらす">
            −
          </button>
          <span className="ud-count">{pick.count}個以上</span>
          <button type="button" className="kit-btn" disabled={!myTurn || pick.count >= totalDice(s)} onClick={() => setCount(pick.count + 1)} aria-label="ふやす">
            ＋
          </button>
        </div>
        <div className="kit-row">
          <button type="button" className="kit-btn is-primary ud-go" disabled={!myTurn || !ok} onClick={() => onAction({ type: "bid", ...pick })}>
            宣言する
          </button>
          <button type="button" className="kit-btn ud-go ud-call" disabled={!myTurn || !s.bid} onClick={() => onAction({ type: "call" })}>
            うそ！
          </button>
        </div>
      </div>
    </GameFrame>
  );
}

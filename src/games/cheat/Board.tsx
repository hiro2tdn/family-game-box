import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { card, judgeOf, rankOf, type CheatAction, type CheatState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<CheatState, CheatAction>) {
  const over = state.winner >= 0;
  const turn = over ? -1 : state.claim ? judgeOf(state) : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const [sel, setSel] = useState<number[]>([]);
  useEffect(() => setSel([]), [state.claim, state.last]);
  const last = state.last;
  const mine = myPlayer !== null ? [...state.hands[myPlayer]].sort((a, b) => rankOf(a) - rankOf(b)) : [];
  return (
    <GameFrame
      className="cheat"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      notes={state.hands.map((h) => `手札 ${h.length}まい`)}
      hint={state.claim ? "うそ？ しんじる？" : `「${state.want}」を1〜4まい出してね（うそでも）`}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last
          ? last.doubt
            ? `${playerLabels[last.judge]}「うそ！」→ ${last.lie ? "うそだった！" : "本当だった！"} ${playerLabels[last.taker]}がひきとり`
            : `${playerLabels[last.judge]}はしんじた`
          : "出す数は 1 から順番"}
      </p>
      <div className="kit-table-area">
        <p className="kit-sub">場 {state.pile.length}まい</p>
        {state.claim ? (
          <>
            <p className="kit-lead">
              {playerLabels[state.claim.seat]}「{state.want} を {state.claim.ids.length}まい」
            </p>
            <div className="kit-row">
              {state.claim.ids.map((id) => (
                <PlayingCard key={id} card={null} small />
              ))}
            </div>
          </>
        ) : (
          <p className="kit-lead">
            次に出す数：<strong style={{ fontSize: "1.6rem" }}>{state.want}</strong>
          </p>
        )}
        {last?.doubt && !state.claim && (
          <div className="kit-row">
            {last.ids.map((id) => (
              <PlayingCard key={id} card={card(id)} small />
            ))}
          </div>
        )}
      </div>
      {myTurn && state.claim && (
        <div className="kit-row">
          <button type="button" className="kit-btn is-primary is-big" onClick={() => onAction({ type: "doubt" })}>
            うそ！
          </button>
          <button type="button" className="kit-btn is-big" onClick={() => onAction({ type: "trust" })}>
            しんじる
          </button>
        </div>
      )}
      {myTurn && !state.claim && (
        <button type="button" className="kit-btn is-primary" disabled={sel.length < 1 || sel.length > 4} onClick={() => onAction({ type: "play", ids: sel })}>
          「{state.want}」として {sel.length}まい出す
        </button>
      )}
      <CardRow
        ids={mine}
        cardOf={card}
        can={() => myTurn && !state.claim}
        picked={sel}
        onPick={(id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : sel.length < 4 ? [...sel, id] : sel)}
      />
    </GameFrame>
  );
}

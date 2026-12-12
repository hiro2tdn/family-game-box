import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { useCardPicks } from "../../platform/ui/useCardPicks";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { card, claimsOf, judgeOf, rankOf, type CheatAction, type CheatState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<CheatState, CheatAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, state.winner >= 0 ? -1 : state.claim ? judgeOf(state) : state.turn);
  const last = state.last;
  const mine = myPlayer !== null ? [...state.hands[myPlayer]].sort((a, b) => rankOf(a) - rankOf(b)) : [];
  const { picked: sel, toggle } = useCardPicks({ among: mine, resetOn: [state.claim, state.last], max: 4 });
  // 言う数（決まった数・1つ下・1つ上）。番が変わったら決まった数にもどす
  const [said, setSaid] = useState<{ key: number; rank: number } | null>(null);
  const rank = said?.key === state.plays && claimsOf(state.want).includes(said.rank) ? said.rank : state.want;
  return (
    <GameFrame
      className="cheat"
      {...frame}
      notes={state.hands.map((h) => `手札 ${h.length}枚`)}
      hint={state.claim ? "うそ？ しんじる？" : "数を選んで1〜4枚出してね"}
    >
      <p className="kit-msg" aria-live="polite">
        {last
          ? last.doubt
            ? `${playerLabels[last.judge]}「うそ！」→ ${last.lie ? "うそだった！" : "本当だった！"} ${playerLabels[last.taker]}が引き取り`
            : `${playerLabels[last.judge]}はしんじた`
          : "決まった数か、その1つ下・1つ上を言って出す"}
      </p>
      <div className="kit-table-area" style={{ minHeight: 150 }}>
        <p className="kit-sub">場 {state.pile.length}枚</p>
        {state.claim ? (
          <>
            <p className="kit-lead">
              {playerLabels[state.claim.seat]}「{state.claim.rank} を {state.claim.ids.length}枚」
            </p>
            <div className="kit-row">
              {state.claim.ids.map((id) => (
                <PlayingCard key={id} card={null} small />
              ))}
            </div>
          </>
        ) : (
          <p className="kit-lead">
            次に出す数：<strong style={{ fontSize: "1.6rem" }}>{state.want}</strong>（{claimsOf(state.want)[0]}・{claimsOf(state.want)[2]} も可）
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
        <>
          <div className="kit-row" role="group" aria-label="言う数">
            {claimsOf(state.want).map((r) => (
              <button key={r} type="button" className={"kit-btn" + (r === rank ? " is-selected" : "")} style={{ minWidth: 56 }} aria-pressed={r === rank} onClick={() => setSaid({ key: state.plays, rank: r })}>
                {r}
              </button>
            ))}
          </div>
          <button type="button" className="kit-btn is-primary" style={{ minWidth: 215 }} disabled={sel.length < 1 || sel.length > 4} onClick={() => onAction({ type: "play", ids: sel, rank })}>
            「{rank}」として {sel.length}枚出す
          </button>
        </>
      )}
      <CardRow
        small // 場のカードを引き取ると手札がとても増えるので、はじめから小さいカード
        ids={mine}
        cardOf={card}
        can={() => myTurn && !state.claim}
        picked={sel}
        onPick={toggle}
      />
    </GameFrame>
  );
}

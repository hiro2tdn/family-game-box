import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { useCardPicks } from "../../platform/ui/useCardPicks";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { actorsOf, card, rankOf, type CheatAction, type CheatState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<CheatState, CheatAction>) {
  const over = state.winner >= 0;
  const actors = actorsOf(state);
  const canAct = !disabled && myPlayer !== null && actors.includes(myPlayer);
  const last = state.last;
  const claim = state.claim;
  const mine = myPlayer !== null ? [...state.hands[myPlayer]].sort((a, b) => rankOf(a) - rankOf(b)) : [];
  const { picked: sel, toggle } = useCardPicks({ among: mine, resetOn: [claim, state.last], max: 4 });
  const answered = (i: number) => (claim && i !== claim.seat ? (claim.calls[i] === null ? "考え中" : "答えた") : undefined);
  return (
    <GameFrame
      className="cheat"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={over || claim ? -1 : state.turn}
      actors={claim ? actors : undefined}
      notes={state.hands.map((h, i) => answered(i) ?? `手札 ${h.length}枚`)}
      hint={claim ? (canAct ? "ダウト？ パス？" : "みんなの答えを待っています") : `「${state.want}」として1〜4枚出してね`}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last
          ? last.caller >= 0
            ? `${playerLabels[last.caller]}「ダウト！」→ ${last.lie ? "うそだった！" : "本当だった！"} ${playerLabels[last.taker]}が引き取り`
            : "ダウトなし"
          : "1から順に、その数だと言って出す"}
      </p>
      <div className="kit-table-area ct-table">
        <p className="kit-sub">場 {state.pile.length}枚</p>
        {claim ? (
          <>
            <p className="kit-lead">
              {playerLabels[claim.seat]}「{claim.rank} を {claim.ids.length}枚」
            </p>
            <div className="kit-row">
              {claim.ids.map((_id, k) => (
                <PlayingCard key={k} card={null} small />
              ))}
            </div>
          </>
        ) : (
          <p className="kit-lead">
            次に出す数：<strong style={{ fontSize: "1.6rem" }}>{state.want}</strong>
          </p>
        )}
        {last && last.caller >= 0 && !claim && (
          <div className="kit-row">
            {last.ids.map((id) => (
              <PlayingCard key={id} card={card(id)} small />
            ))}
          </div>
        )}
      </div>
      {canAct && claim && (
        <div className="kit-row">
          <button type="button" className="kit-btn is-primary is-big" onClick={() => onAction({ type: "doubt" })}>
            ダウト！
          </button>
          <button type="button" className="kit-btn is-big" onClick={() => onAction({ type: "pass" })}>
            パス
          </button>
        </div>
      )}
      {canAct && !claim && (
        <button type="button" className="kit-btn is-primary" style={{ minWidth: 215 }} disabled={sel.length < 1 || sel.length > 4} onClick={() => onAction({ type: "play", ids: sel })}>
          「{state.want}」として {sel.length}枚出す
        </button>
      )}
      <CardRow
        small // 場のカードを引き取ると手札がとても増えるので、はじめから小さいカード
        ids={mine}
        cardOf={card}
        can={() => canAct && !claim}
        picked={sel}
        onPick={toggle}
      />
    </GameFrame>
  );
}

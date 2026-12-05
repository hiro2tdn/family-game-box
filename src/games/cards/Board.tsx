import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { MyBar, PlayerChips } from "../../platform/ui/PlayerPanel";
import { canPlay, DECK, getTurn, isOver, SUITS, topCard, type CardsAction, type CardsState } from "./engine";
import "./style.css";

function CardFace({ id, small }: { id: number; small?: boolean }) {
  const c = DECK[id];
  if (c.suit < 0) {
    return (
      <span className={"cd-card cd-wild" + (small ? " is-small" : "")}>
        <span className="cd-wild-label">どれでも</span>
      </span>
    );
  }
  return (
    <span className={"cd-card" + (small ? " is-small" : "")} style={{ background: SUITS[c.suit].color }}>
      <span className="cd-num">{c.num}</span>
    </span>
  );
}

const cardName = (id: number) => (DECK[id].suit < 0 ? "どれでもカード" : `${SUITS[DECK[id].suit].name}の${DECK[id].num}`);

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<CardsState, CardsAction>) {
  const turn = getTurn(state);
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const counts = state.hands.map((h) => h.length);
  const hand = myPlayer !== null ? [...state.hands[myPlayer]].sort((a, b) => DECK[a].suit - DECK[b].suit || DECK[a].num - DECK[b].num) : [];
  /** どれでもカードを出すときに、色をえらんでいるカード */
  const [wildPick, setWildPick] = useState<number | null>(null);
  useEffect(() => setWildPick(null), [state.pile.length, myTurn]);
  const top = topCard(state);
  const last = state.last;
  const lastText = !last
    ? "色か数が同じカードを出そう"
    : last.kind === "play"
      ? `${playerLabels[last.player]}が${cardName(last.card)}を出しました` + (DECK[last.card].suit < 0 ? `（${SUITS[last.suit].name}にしました）` : "")
      : last.kind === "draw"
        ? `${playerLabels[last.player]}が1枚引きました`
        : `${playerLabels[last.player]}は引けませんでした`;

  const play = (id: number) => {
    if (!myTurn || !canPlay(state, id)) return;
    if (DECK[id].suit < 0) setWildPick(id);
    else onAction({ type: "play", card: id });
  };

  return (
    <div className="cards">
      <PlayerChips labels={playerLabels} myPlayer={myPlayer} turn={turn} scores={counts} unit="枚" />
      <div className="cd-table">
        <div className="cd-center">
          <button className="cd-deck" disabled={!myTurn} onClick={() => myTurn && onAction({ type: "draw" })} aria-label={`山札から1枚引く（のこり${state.deck.length}枚）`}>
            <span className="cd-card cd-back" />
            <span className="cd-deck-label">{myTurn ? "引く" : `山札 ${state.deck.length}`}</span>
          </button>
          <div className="cd-pile" aria-label={`いちばん上：${cardName(top)}`}>
            <span key={top} className="cd-pile-top">
              <CardFace id={top} />
            </span>
            <span className="cd-suit" style={{ background: SUITS[state.suit].color }}>
              今の色：{SUITS[state.suit].name}
            </span>
          </div>
        </div>
        <p className="cd-last" aria-live="polite">{lastText}</p>
      </div>
      {wildPick !== null ? (
        <div className="cd-wildpick" role="group" aria-label="色をえらぶ">
          <span>どの色にする？</span>
          <div className="cd-wildpick-row">
            {SUITS.map((s, k) => (
              <button key={k} className="cd-suit-btn" style={{ background: s.color }} onClick={() => onAction({ type: "play", card: wildPick, suit: k })}>
                {s.name}
              </button>
            ))}
          </div>
          <button className="btn-text" onClick={() => setWildPick(null)}>やめる</button>
        </div>
      ) : (
        <div className="cd-hand" role="group" aria-label="あなたの手札">
          {hand.map((id) => {
            const ok = myTurn && canPlay(state, id);
            return (
              <button key={id} className={"cd-hand-card" + (ok ? " can" : "")} disabled={!ok} onClick={() => play(id)} aria-label={cardName(id) + (ok ? "（出せます）" : "")}>
                <CardFace id={id} small />
              </button>
            );
          })}
        </div>
      )}
      <MyBar
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={turn}
        scores={counts}
        unit="枚"
        hint="浮いているカードを出すか、山札から引こう"
        canResign={!disabled && !isOver(state)}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      />
    </div>
  );
}

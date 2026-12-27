import { useState, type CSSProperties } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { PlayingCard } from "../../platform/ui/PlayingCard";
import { card, fits, leftOf, SLOTS, type ShedAction, type ShedState } from "./rules";
import "./style.css";

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ShedState, ShedAction>) {
  const me = myPlayer ?? 0;
  const live = !disabled && myPlayer !== null && !s.over;
  const [sel, setSel] = useState<{ card: number; plays: number } | null>(null);
  const picked = sel && s.slots[me].includes(sel.card) ? sel.card : null;
  const play = (c: number, pile: 0 | 1) => {
    onAction({ type: "play", card: c, pile, top: s.piles[pile] });
    setSel(null);
  };
  const tapCard = (c: number) => {
    const ok = ([0, 1] as const).filter((p) => fits(c, s.piles[p]));
    if (ok.length === 1) play(c, ok[0]);
    else if (ok.length === 2) setSel(picked === c ? null : { card: c, plays: s.plays });
  };
  const last = s.last;
  /** カードの大きさを決める、ほかの人の段の数（style.css の --ch） */
  const fit = { "--others": s.players - 1 } as CSSProperties;
  return (
    <GameFrame
      className="quickshed"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={[]}
      scores={s.slots.map((_, i) => leftOf(s, i))}
      unit="枚"
      hint={live ? (picked !== null ? "出す場札をタップ" : "1つちがいのカードをどんどん出そう") : ""}
      canResign={!disabled && !s.over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="qs-others">
        {s.slots.map((sl, i) =>
          i === me ? null : (
            <div key={i} className={`qs-other seat-c${i}`}>
              <span className="qs-name">{playerLabels[i]}</span>
              <div className="qs-mini">
                {sl.map((c, k) => (
                  <span key={k} className={"qs-slot" + (c === null ? " is-empty" : "")}>
                    {c !== null && <PlayingCard card={card(c)} small />}
                  </span>
                ))}
              </div>
              <span className="qs-stock">山{s.stocks[i].length}</span>
            </div>
          ),
        )}
      </div>
      <p className="kit-msg" aria-live="polite">
        {s.over ? "おしまい！" : last ? `${playerLabels[last.seat]}が出した` : s.flips ? "場札をめくり直した" : "スタート！"}
      </p>
      <div className="kit-table-area qs-table" style={fit}>
        {([0, 1] as const).map((p) => {
          const can = live && picked !== null && fits(picked, s.piles[p]);
          return (
            <button
              key={p}
              type="button"
              className={"qs-pile" + (can ? " can" : "") + (last?.pile === p ? ` seat-c${last.seat} is-last` : "")}
              disabled={!can}
              onClick={() => picked !== null && play(picked, p)}
              aria-label={`場札${p + 1}`}
            >
              <PlayingCard card={card(s.piles[p])} />
            </button>
          );
        })}
        <span className="qs-spare">場札の山 {s.spare.length}</span>
      </div>
      <div className="qs-mine" style={fit}>
        {Array.from({ length: SLOTS }, (_, k) => {
          const c = s.slots[me]?.[k] ?? null;
          const can = live && c !== null && (fits(c, s.piles[0]) || fits(c, s.piles[1]));
          return (
            <span key={k} className={"qs-myslot" + (c === null ? " is-empty" : "")}>
              {c !== null && <PlayingCard card={card(c)} can={can} picked={picked === c} onClick={() => tapCard(c)} />}
            </span>
          );
        })}
      </div>
      <p className="qs-left">自分の山 残り{s.stocks[me]?.length ?? 0}枚</p>
    </GameFrame>
  );
}

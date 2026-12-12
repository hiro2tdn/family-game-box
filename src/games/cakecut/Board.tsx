import { useEffect, useState } from "react";
import { SUITS } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { PlayingCard } from "../../platform/ui/PlayingCard";
import { card, isOver, pileCards, scoresOf, totalCuts, type CakeAction, type CakeState } from "./rules";
import "./style.css";

const PILE_NAMES = ["A", "B", "C", "D"];
/** 山に入れていないカード */
const POOL = -1;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<CakeState, CakeAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(s) ? -1 : s.turn);
  const cutting = !isOver(s) && !s.piles;
  const [plan, setPlan] = useState<number[]>(() => s.table.map(() => POOL));
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    setPlan(s.table.map(() => POOL));
    setSel(null);
  }, [s.cut, s.table]);
  const myCut = cutting && myTurn;
  // 分けている間は自分の案、そのあとは決まった山。取る番でなくても山は見える
  const view = { table: s.table, piles: myCut ? plan : s.piles };
  const suitNote = (p: number) => SUITS.map((u, k) => `${u.mark}${s.got[p].filter((id) => card(id).suit === k).length}`).join(" ");
  const hint = isOver(s) ? "" : cutting ? (myTurn ? "カードを選んで、入れる山をタッチ" : "") : "ほしい山を選んでね";
  const pool = s.table.map((id, i) => ({ id, i })).filter(({ i }) => myCut && plan[i] === POOL);
  const tapCard = (i: number) => myCut && setSel(sel === i ? null : i);
  const tapPile = (k: number) => {
    if (myCut) {
      if (sel === null) return;
      setPlan(plan.map((x, i) => (i === sel ? k : x)));
      setSel(null);
    } else if (myTurn && s.piles && s.takenBy[k] < 0) onAction({ type: "take", pile: k });
  };
  const status = isOver(s)
    ? "おわり"
    : cutting
      ? `${playerLabels[s.cutter]}が分けています（${s.cut + 1}/${totalCuts(s.players)}回め）`
      : `${playerLabels[s.cutter]}が分けた山。${playerLabels[s.turn]}が選ぶ番`;
  return (
    <GameFrame className="cakecut" {...frame} scores={scoresOf(s.got)} unit="点" notes={s.got.map((_, p) => suitNote(p))} hint={hint}>
      <p className="kit-msg" aria-live="polite">
        {status}
      </p>
      <div className="cc-pool">
        {myCut ? (
          pool.length ? (
            pool.map(({ id, i }) => <PlayingCard key={id} card={card(id)} small can picked={sel === i} onClick={() => tapCard(i)} />)
          ) : (
            <span className="kit-sub">全部分けたら「これで分ける」</span>
          )
        ) : cutting ? (
          s.table.map((id) => <PlayingCard key={id} card={card(id)} small />)
        ) : (
          <span className="kit-sub">{isOver(s) ? "" : "親は最後に残った山をもらいます"}</span>
        )}
      </div>
      <div className="cc-piles">
        {Array.from({ length: s.players }, (_, k) => {
          const taker = myCut || cutting ? -1 : s.takenBy[k];
          const can = myCut ? sel !== null : myTurn && !!s.piles && s.takenBy[k] < 0;
          const ids = view.piles ? pileCards(view, k) : [];
          return (
            <div key={k} className={"cc-pile" + (taker >= 0 ? ` is-taken seat-c${taker}` : "") + (can ? " can" : "")}>
              <button type="button" className="cc-pile-head kit-btn" disabled={!can} onClick={() => tapPile(k)}>
                山{PILE_NAMES[k]}
                <span className="cc-taker">{taker >= 0 ? `→ ${playerLabels[taker]}` : myCut ? "に入れる" : "を取る"}</span>
              </button>
              <div className="cc-pile-cards">
                {ids.map((id) => {
                  const i = s.table.indexOf(id);
                  return myCut ? (
                    <PlayingCard key={id} card={card(id)} small can picked={sel === i} onClick={() => tapCard(i)} />
                  ) : (
                    <PlayingCard key={id} card={card(id)} small />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className={"kit-btn is-primary cc-go" + (myCut ? "" : " is-off")}
        disabled={!myCut || plan.some((k) => k === POOL)}
        onClick={() => onAction({ type: "cut", piles: plan })}
      >
        これで分ける
      </button>
    </GameFrame>
  );
}

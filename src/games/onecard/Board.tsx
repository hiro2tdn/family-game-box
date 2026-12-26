import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { seatsMeLast } from "../../platform/ui/PlayerPanel";
import { OneCard } from "./art";
import { actorsOf, CARD_HELP, CARD_NAMES, needsTarget, playableOf, targetsOf, winsToWin, type OneCardAction, type OneCardState } from "./rules";
import "./style.css";

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<OneCardState, OneCardAction>) {
  const me = myPlayer ?? 0;
  const actors = actorsOf(s);
  const canAct = !disabled && myPlayer !== null && actors.includes(me);
  const myTurn = canAct && !s.ended;
  const [pick, setPick] = useState<{ card: number | null; target: number | null; guess: number | null; key: string }>({ card: null, target: null, guess: null, key: "" });
  const key = `${s.round}-${s.discards.flat().length}`;
  const cur = pick.key === key ? pick : { card: null, target: null, guess: null, key };
  const set = (p: Partial<typeof cur>) => setPick({ ...cur, ...p, key });
  const playable = myTurn ? playableOf(s, me) : [];
  const card = cur.card !== null && playable.includes(cur.card) ? cur.card : null;
  const targets = card !== null ? targetsOf(s, me, card) : [];
  const needT = card !== null && needsTarget(card) && targets.length > 0;
  const target = needT && cur.target !== null && targets.includes(cur.target) ? cur.target : null;
  const needG = card === 1 && needT;
  const ready = card !== null && (!needT || target !== null) && (!needG || cur.guess !== null);
  const name = (i: number) => playerLabels[i];

  // 前のできごと（見た数は、見た人と見られた人だけに出す）
  const l = s.last;
  let msg = `${s.round + 1}回目`;
  if (l) {
    const t = l.target !== null ? name(l.target) : "";
    msg = `${name(l.seat)}：${l.card} ${CARD_NAMES[l.card]}`;
    if (l.card === 1 && l.target !== null) msg += `（${t}は${l.guess}？ → ${l.hit ? "当たり！" : "はずれ"}）`;
    else if (l.card === 2 && l.target !== null) msg += me === l.seat ? `（${t}の手札は ${l.seen}）` : `（${t}の手札を見た）`;
    else if (l.card === 3 && l.target !== null) msg += me === l.seat || me === l.target ? `（${name(l.seat)} ${l.mine}・${t} ${l.seen}）` : `（${t}と比べた）`;
    else if (l.card === 5 && l.target !== null) msg += `（${t}が ${l.seen} を捨てた）`;
    else if (l.card === 6 && l.target !== null) msg += `（${t}と取りかえた）`;
    else if (needsTarget(l.card)) msg += "（だれも選べなかった）";
    if (l.outSeat !== null) msg += ` ${name(l.outSeat)}はアウト`;
  }
  const endLine = s.ended ? `${s.ended.winners.map(name).join("・")}がこの回の勝ち！${s.ended.why === "deck" ? "（山がなくなった）" : ""}` : "";

  return (
    <GameFrame
      className="onecard"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={s.over || s.ended ? -1 : s.turn}
      actors={actors}
      scores={s.wins}
      unit="勝"
      notes={s.out.map((o, i) => (s.ended ? "" : o ? "アウト" : s.safe[i] ? "守られている" : ""))}
      hint={!canAct ? "" : s.ended ? "「次へ」を押してね" : card === null ? "出すカードを選んでね" : needT && target === null ? "相手を選んでね" : needG && cur.guess === null ? "当てる数を選んでね" : "「出す」で決定"}
      canResign={!disabled && !s.over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {s.round + 1}回目・{winsToWin(s.players)}回勝ったら勝ち・山 {s.deck.length}枚
      </p>
      <p className="kit-msg oc-msg" aria-live="polite">
        {s.ended ? endLine : msg}
      </p>
      {s.faceUp.length > 0 && (
        <div className="oc-faceup">
          <span>抜いたカード</span>
          {s.faceUp.map((c, k) => (
            <OneCard key={k} c={c} name={CARD_NAMES[c]} small />
          ))}
        </div>
      )}
      <ul className="oc-seats">
        {seatsMeLast(s.players, myPlayer).map((i) => (
          <li key={i} className={`seat-c${i}` + (s.out[i] ? " is-out" : "")}>
            <span className="oc-name">{name(i)}</span>
            <span className="oc-discards">
              {s.ended && s.hands[i][0] !== undefined && <OneCard c={s.hands[i][0]} name={CARD_NAMES[s.hands[i][0]]} small />}
              {s.discards[i].map((c, k) => (
                <OneCard key={k} c={c} name={CARD_NAMES[c]} small />
              ))}
            </span>
          </li>
        ))}
      </ul>
      <div className="oc-play">
        <div className="oc-hand">
          {[0, 1].map((k) => {
            const c = s.hands[me]?.[k];
            if (c === undefined) return <span key={k} className="oc-slot" />;
            const can = playable.includes(c);
            return (
              <button key={k} type="button" className={"oc-slot" + (can ? " can" : "") + (card === c ? " is-picked" : "")} disabled={!can} onClick={() => set({ card: c, target: null, guess: null })}>
                <OneCard c={c} name={CARD_NAMES[c]} />
              </button>
            );
          })}
        </div>
        <p className="oc-help">{card !== null ? CARD_HELP[card] : " "}</p>
        <div className="oc-choose">
          <div className="oc-targets">
            {seatsMeLast(s.players, myPlayer).map((i) => (
              <button
                key={i}
                type="button"
                className={`kit-btn oc-target seat-c${i}` + (target === i ? " is-picked" : "") + (needT ? "" : " is-hidden")}
                disabled={!needT || !targets.includes(i)}
                onClick={() => set({ target: i })}
              >
                {name(i)}
              </button>
            ))}
          </div>
          <div className={"oc-guesses" + (needG ? "" : " is-hidden")}>
            {[2, 3, 4, 5, 6, 7, 8].map((g) => (
              <button key={g} type="button" className={"kit-btn" + (cur.guess === g ? " is-picked" : "")} disabled={!needG} onClick={() => set({ guess: g })}>
                {g}
              </button>
            ))}
          </div>
        </div>
        {s.ended ? (
          <button type="button" className="kit-btn is-primary oc-go" disabled={!canAct} onClick={() => onAction({ type: "next" })}>
            次へ
          </button>
        ) : (
          <button
            type="button"
            className="kit-btn is-primary oc-go"
            disabled={!ready}
            onClick={() => card !== null && onAction({ type: "play", card, target: target ?? undefined, guess: needG ? (cur.guess ?? undefined) : undefined })}
          >
            出す
          </button>
        )}
      </div>
    </GameFrame>
  );
}

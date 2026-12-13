import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { FudaArt, FudaBack } from "./art";
import { actorsOf, FUDA, fudaName, matchesOf, pointsOf, ROUNDS, TAG_NAMES, yakuOf, type KoiAction, type KoiState } from "./rules";
import "./style.css";

function Taken({ s, seat, label }: { s: KoiState; seat: number; label: string }) {
  const ids = s.taken[seat];
  const n = (k: string) => ids.filter((i) => FUDA[i].kind === k).length;
  const specials = ids.flatMap((i) => {
    const f = FUDA[i];
    if (f.tag && f.tag !== "rain") return [TAG_NAMES[f.tag]];
    if (f.ribbon === "aka") return ["赤"];
    if (f.ribbon === "ao") return ["青"];
    return [];
  });
  const yaku = yakuOf(ids);
  return (
    <div className={`kk-taken seat-c${seat}`}>
      <div className="kk-taken-top">
        <span className="kk-who">{label}</span>
        <span className="kk-count">光{n("hikari")} タネ{n("tane")} 短冊{n("tan")} カス{n("kasu")}</span>
        <span className={"kk-koi" + (s.koi[seat] > 0 ? "" : " is-hidden")}>こいこい中</span>
      </div>
      <div className="kk-taken-sub">{yaku.length ? `役：${yaku.map((y) => `${y.name}${y.points}`).join("・")}（${pointsOf(ids)}点）` : specials.length ? `取った：${specials.join("・")}` : " "}</div>
    </div>
  );
}

function Card({ id, small }: { id: number; small?: boolean }) {
  return (
    <span className={"kk-card" + (small ? " is-small" : "")} title={fudaName(id)}>
      <FudaArt id={id} />
    </span>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<KoiState, KoiAction>) {
  const me = myPlayer ?? 0;
  const them = 1 - me;
  const actors = actorsOf(s);
  const canAct = !disabled && myPlayer !== null && actors.includes(me);
  const playing = canAct && !s.ended && !s.deciding;
  const key = `${s.round}-${s.moves}`;
  const [pick, setPick] = useState<{ card: number | null; key: string }>({ card: null, key: "" });
  const card = playing && pick.key === key && pick.card !== null && s.hands[me].includes(pick.card) ? pick.card : null;
  const matches = card !== null ? matchesOf(s.field, card) : [];
  const needTake = matches.length === 2;
  const name = (i: number) => playerLabels[i];

  const l = s.last;
  const msg = s.ended ? (
    s.ended.winner === null ? (
      "だれもあがれなかった（0点）"
    ) : (
      `${name(s.ended.winner)}があがり！ ${s.ended.yaku.map((y) => y.name).join("・")}　${s.ended.points}点${s.ended.doubled ? "（こいこい返しで2倍）" : ""}`
    )
  ) : s.deciding ? (
    `${name(s.turn)}に役ができた！ あがるか、こいこいするか…`
  ) : l ? (
    <>
      <span>{name(l.seat)}：</span>
      <Card id={l.played} small />
      <span>{l.playTook.length ? `${l.playTook.length}枚取った` : "置いた"}・めくり</span>
      <Card id={l.drawn} small />
      <span>{l.drawTook.length ? `${l.drawTook.length}枚取った` : "置いた"}</span>
    </>
  ) : (
    `${s.round + 1}回目。${name(s.dealer)}から`
  );

  const hint = !canAct
    ? ""
    : s.ended
      ? "「次へ」を押してね"
      : s.deciding
        ? "「あがり」で点をもらう／「こいこい」で続ける"
        : card === null
          ? "手札を1枚選んでね"
          : needTake
            ? "取る札を場から選んでね"
            : matches.length
              ? "「出す」で取る"
              : "「出す」で場に置く";

  return (
    <GameFrame
      className="koikoi"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={s.over || s.ended ? -1 : s.turn}
      actors={actors}
      scores={s.scores}
      unit="点"
      hint={hint}
      canResign={!disabled && !s.over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {s.round + 1}/{ROUNDS}回目・山 {s.deck.length}枚・{name(them)}の手札 {s.hands[them].length}枚
      </p>
      <Taken s={s} seat={them} label={name(them)} />
      <p className="kit-msg kk-msg" aria-live="polite">
        {msg}
      </p>
      <div className="kk-field">
        <span className="kk-deck">
          <FudaBack />
        </span>
        {s.field.map((c) => {
          const hit = matches.includes(c);
          return (
            <button
              key={c}
              type="button"
              className={"kk-slot" + (hit ? " is-match" : "")}
              disabled={!hit}
              onClick={() => card !== null && onAction({ type: "play", card, take: needTake ? c : undefined })}
            >
              <Card id={c} />
            </button>
          );
        })}
      </div>
      <Taken s={s} seat={me} label="自分" />
      <div className="kk-hand">
        {Array.from({ length: 8 }, (_, k) => {
          const c = s.hands[me]?.[k];
          if (c === undefined) return <span key={k} className="kk-slot" />;
          return (
            <button key={c} type="button" className={"kk-slot" + (card === c ? " is-picked" : "")} disabled={!playing} onClick={() => setPick({ card: c, key })}>
              <Card id={c} />
            </button>
          );
        })}
      </div>
      <div className="kk-buttons">
        {s.ended ? (
          <>
            <button type="button" className="kit-btn is-primary" disabled={!canAct} onClick={() => onAction({ type: "next" })}>
              次へ
            </button>
            <span />
          </>
        ) : s.deciding && canAct ? (
          <>
            <button type="button" className="kit-btn is-primary" onClick={() => onAction({ type: "stop" })}>
              あがり（{pointsOf(s.taken[me]) * (s.koi[them] > 0 ? 2 : 1)}点）
            </button>
            <button type="button" className="kit-btn" onClick={() => onAction({ type: "koi" })}>
              こいこい
            </button>
          </>
        ) : (
          <>
            <button type="button" className="kit-btn is-primary" disabled={card === null || needTake} onClick={() => card !== null && onAction({ type: "play", card })}>
              出す
            </button>
            <span className="kk-pick">{card !== null ? fudaName(card) : ""}</span>
          </>
        )}
      </div>
    </GameFrame>
  );
}

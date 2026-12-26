import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { TileArt } from "./art";
import { waitsOf, YAKUMAN } from "./hand";
import { afterDiscard, canRiichiWith, canTsumo, isFuriten, ROUNDS, type BambooAction, type BambooState, type Discard } from "./rules";
import "./style.css";

const HAND = 13;
/** 1局で1人が捨てる枚数の一番多い数（山は10枚） */
const MOST_DISCARDS = 5;

function River({ list, label, last }: { list: Discard[]; label: string; last: boolean }) {
  return (
    <div className="bm-river" aria-label={`${label}の捨て牌`}>
      <span className="bm-river-name">{label}</span>
      {Array.from({ length: MOST_DISCARDS }, (_, k) => (
        <span key={k} className={"bm-put" + (list[k]?.riichi ? " is-riichi" : "") + (last && k === list.length - 1 ? " is-last" : "")}>
          {list[k] && <TileArt tile={list[k].tile} />}
        </span>
      ))}
    </div>
  );
}

function Shown({ tiles, extra }: { tiles: number[]; extra?: number | null }) {
  return (
    <div className="bm-shown">
      {tiles.map((t, k) => (
        <span key={k}>
          <TileArt tile={t} />
        </span>
      ))}
      <span className="is-extra">{extra ? <TileArt tile={extra} /> : null}</span>
    </div>
  );
}

/** 局の終わりに、盤の上に重ねて出す結果 */
function RoundResult({ s, names, me, onNext }: { s: BambooState; names: string[]; me: number; onNext: (() => void) | null }) {
  const end = s.end!;
  const last = s.round + 1 >= ROUNDS || s.points.some((p) => p <= 0);
  return (
    <div className="bm-end" aria-live="polite">
      <p className="bm-end-title">{end.winner === null ? "流局" : `${names[end.winner]}の${end.tsumo ? "ツモ" : "ロン"}！`}</p>
      {end.winner !== null && end.score ? (
        <>
          <Shown tiles={s.hands[end.winner]} extra={end.tile} />
          <ul className="bm-yaku">
            {end.score.yaku.map((y) => (
              <li key={y.name}>
                {y.name}
                {y.han < YAKUMAN && <small>{y.han}翻</small>}
              </li>
            ))}
          </ul>
          <p className="bm-end-points">
            {end.score.yaku[0].han < YAKUMAN && <small>{end.score.han}翻</small>} {end.score.rank} {end.score.points}
            <small>点</small>
          </p>
        </>
      ) : (
        // 相手が奥（上）、自分が手前（下）
        [1 - me, me].map((p) => (
          <div key={p} className={`bm-end-hand seat-c${p}`}>
            <span className="bm-river-name">
              {names[p]}（{waitsOf(s.hands[p]).length > 0 ? "テンパイ" : "ノーテン"}）
            </span>
            <Shown tiles={s.hands[p]} />
          </div>
        ))
      )}
      <button type="button" className="kit-btn is-primary bm-next" disabled={!onNext} onClick={() => onNext?.()}>
        {last ? "結果を見る" : "次の局へ"}
      </button>
    </div>
  );
}

export function Board(props: BoardProps<BambooState, BambooAction>) {
  const { state: s, playerLabels: names, onAction } = props;
  const me = props.myPlayer === 1 ? 1 : 0;
  const them = 1 - me;
  const ended = s.phase === "end";
  const { myTurn, frame } = turnFrame(props, s.over || ended ? -1 : s.turn);
  const canAct = !props.disabled && props.myPlayer !== null && !s.over;
  const [sel, setSel] = useState<{ slot: number; moves: number } | null>(null);

  const hand = s.hands[me];
  const mine = myTurn && s.phase === "discard" && s.drawn !== null;
  const asked = myTurn && s.phase === "ron";
  // 手牌は 0〜12、引いた牌は 13。リーチのあとは引いた牌だけ
  const slot = mine ? (s.riichi[me] ? HAND : sel?.moves === s.moves ? sel.slot : null) : null;
  const tileAt = (k: number): number | null => (k === HAND ? (mine ? s.drawn : null) : (hand[k] ?? null));
  const picked = slot === null ? null : tileAt(slot);
  const discard = (riichi: boolean) => {
    if (picked === null) return;
    onAction({ type: "discard", tile: picked, riichi });
    setSel(null);
  };
  const tap = (k: number) => {
    if (slot === k) discard(false);
    else setSel({ slot: k, moves: s.moves });
  };
  const winNow = mine && canTsumo(s, me);
  const riichiOk = mine && picked !== null && canRiichiWith(s, me, picked);

  // 待ちのヒント：選んだ牌を捨てたあとの待ち。選んでいなければ今の待ち
  const waitLine = () => {
    if (!s.hints || ended || (mine && picked === null)) return "";
    const h = mine && picked !== null ? afterDiscard(s, me, picked) : hand;
    const waits = waitsOf(h);
    if (waits.length === 0) return mine ? "これを捨てると、まだテンパイではない" : "";
    const furiten = isFuriten(s, me, waits) || (mine && picked !== null && waits.includes(picked));
    return `${mine ? "これを捨てると" : ""}待ちは ${waits.join("・")}${furiten ? "（フリテン）" : ""}`;
  };
  const keepsTenpai = (t: number) => s.hints && mine && !s.riichi[me] && waitsOf(afterDiscard(s, me, t)).length > 0;

  const hint = asked
    ? "ロンできます"
    : winNow
      ? "ツモであがれます"
      : s.riichi[me]
        ? "引いた牌をそのまま捨てる"
        : picked !== null
          ? "もう一度タップで捨てる"
          : "捨てる牌を選ぶ";
  const lastSeat = s.phase === "discard" ? 1 - s.turn : s.phase === "ron" ? them : -1;

  return (
    <GameFrame
      className="bamboo"
      {...frame}
      canResign={canAct}
      actors={ended && !s.over ? [0, 1].filter((p) => !s.ready[p]) : undefined}
      // 点はいつも1000点きざみ。長いので、下の3けたは小さく出す
      scores={s.points.map((p) => p / 1000)}
      unit="000点"
      notes={[0, 1].map((p) => [s.dealer === p ? "親" : "子", s.riichi[p] ? "リーチ" : ""].filter(Boolean).join("・"))}
      hint={ended ? "ボタンを押して進む" : hint}
    >
      <p className="kit-msg">
        第{s.round + 1}局（全{ROUNDS}局）　山の残り {s.wall.length}枚
      </p>
      <div className="bm-back" aria-label={`${names[them]}の手牌`}>
        {Array.from({ length: HAND + 1 }, (_, k) => (
          <span key={k} className={k === HAND ? "is-extra" : ""}>
            {(k < HAND || (s.phase === "discard" && s.turn === them)) && <TileArt tile={0} />}
          </span>
        ))}
      </div>
      <div className="kit-table-area bm-table">
        <River list={s.discards[them]} label={names[them]} last={lastSeat === them} />
        <River list={s.discards[me]} label={names[me]} last={lastSeat === me} />
      </div>
      <p className="bm-wait" aria-live="polite">
        {waitLine()}
      </p>
      <div className="bm-hand">
        {Array.from({ length: HAND + 1 }, (_, k) => {
          const t = tileAt(k);
          const can = mine && t !== null && (!s.riichi[me] || k === HAND);
          return (
            <button
              key={k}
              type="button"
              className={
                "bm-slot" + (slot === k ? " is-picked" : "") + (k === HAND ? " is-drawn" : "") + (t === null ? " is-empty" : "") + (t !== null && keepsTenpai(t) ? " is-tenpai" : "")
              }
              disabled={!can}
              aria-pressed={slot === k}
              onClick={() => tap(k)}
            >
              <TileArt tile={t ?? 0} />
            </button>
          );
        })}
      </div>
      <div className="bm-actions">
        {asked ? (
          <button type="button" className="kit-btn" onClick={() => onAction({ type: "pass" })}>
            見送る
          </button>
        ) : (
          <button type="button" className="kit-btn" disabled={!riichiOk} onClick={() => discard(true)}>
            リーチ
          </button>
        )}
        <button type="button" className="kit-btn" disabled={picked === null} onClick={() => discard(false)}>
          捨てる
        </button>
        <button type="button" className={"kit-btn bm-win" + (asked || winNow ? " is-on" : "")} disabled={!asked && !winNow} onClick={() => onAction({ type: asked ? "ron" : "tsumo" })}>
          {asked ? "ロン" : "ツモ"}
        </button>
      </div>
      {ended && !s.over && <RoundResult s={s} names={names} me={me} onNext={canAct && !s.ready[me] ? () => onAction({ type: "next" }) : null} />}
    </GameFrame>
  );
}

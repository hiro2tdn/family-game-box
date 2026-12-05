import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { MyBar, PlayerChips } from "../../platform/ui/PlayerPanel";
import { BONUS, BONUS_AT, CATEGORIES, getTurn, isOver, ROLLS, scoreFor, totalOf, UPPER, upperSum, type YachtAction, type YachtState } from "./engine";
import "./style.css";

/** 表の見出しに出す短い呼び名（「（CPU）」は外して4文字まで。CPU かどうかは上の札で分かる） */
const shortName = (label: string) => [...label.replace(/（CPU）$/, "")].slice(0, 4).join("");

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<YachtState, YachtAction>) {
  const { sheet, dice, left, last, players } = state;
  const turn = getTurn(state);
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const totals = sheet.map(totalOf);
  const rolled = left < ROLLS;
  /** のこすサイコロ（自分の番のあいだだけ、この画面で持つ） */
  const [hold, setHold] = useState<boolean[]>([]);
  /** 点をつけようとえらんだ役（もう一度タップでつける） */
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    setPick(null);
    if (left === ROLLS) setHold([]);
  }, [state.rolls, left, turn]);

  // 自分の席を左に、あとは番の順
  const order = Array.from({ length: players }, (_, i) => ((myPlayer ?? 0) + i) % players);
  const canPick = myTurn && rolled;
  const tapCat = (cat: number) => {
    if (!canPick || myPlayer === null || sheet[myPlayer][cat] !== null) return;
    if (pick === cat) onAction({ type: "score", cat });
    else setPick(cat);
  };
  const rolledNow = last?.kind === "roll" ? last.rolled : [];
  const hint = !rolled ? "「ふる」でサイコロをふろう" : pick !== null ? `もう一度タップで「${CATEGORIES[pick].name}」に${scoreFor(dice, pick)}点` : left > 0 ? "のこすサイコロをタップしてふりなおすか、役をえらぼう" : "点をつける役をえらぼう";

  return (
    <div className="yacht">
      <PlayerChips labels={playerLabels} myPlayer={myPlayer} turn={turn} scores={totals} unit="点" />
      <div className="yc-sheet-wrap">
        <table className="yc-sheet">
          <thead>
            <tr>
              <th />
              {order.map((p) => (
                <th key={p} className={`seat-c${p}` + (p === turn ? " is-turn" : "")}>
                  <span className="seat-dot" />
                  {p === myPlayer ? "あなた" : shortName(playerLabels[p] ?? "")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CATEGORIES.map((c, cat) => (
              <tr key={cat} className={cat === UPPER ? "yc-gap" : ""}>
                <th scope="row" title={c.note}>{c.name}</th>
                {order.map((p) => {
                  const v = sheet[p][cat];
                  const mine = p === myPlayer && canPick && v === null;
                  return (
                    <td
                      key={p}
                      className={(mine ? "can" : "") + (mine && pick === cat ? " is-pick" : "") + (last?.kind === "score" && last.player === p && last.cat === cat ? " is-new" : "")}
                      onClick={() => mine && tapCat(cat)}
                      role={mine ? "button" : undefined}
                      aria-label={mine ? `${c.name}に${scoreFor(dice, cat)}点つける` : undefined}
                    >
                      {v !== null ? v : mine ? <span className="yc-preview">{scoreFor(dice, cat)}</span> : p === turn && rolled && turn !== myPlayer ? <span className="yc-preview">{scoreFor(dice, cat)}</span> : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="yc-sub">
              <th scope="row">ボーナス</th>
              {order.map((p) => (
                <td key={p}>{upperSum(sheet[p]) >= BONUS_AT ? BONUS : <small>{upperSum(sheet[p])}/{BONUS_AT}</small>}</td>
              ))}
            </tr>
            <tr className="yc-total">
              <th scope="row">合計</th>
              {order.map((p) => (
                <td key={p}>{totals[p]}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="yc-dice">
        {dice.map((d, i) => {
          const held = rolled && !!hold[i];
          const can = myTurn && rolled && left > 0;
          return (
            <button
              key={i}
              className="yc-die"
              disabled={!can}
              onClick={() => can && setHold((h) => dice.map((_, k) => (k === i ? !h[k] : !!h[k])))}
              aria-label={d ? `サイコロ ${d}` + (held ? "（のこす）" : "") : "まだふっていないサイコロ"}
            >
              <Die key={`${i}:${state.rolls}`} value={d} size={50} held={held} rolling={rolledNow.includes(i) && !!d} />
              <small>{held ? "のこす" : ""}</small>
            </button>
          );
        })}
        <button
          className="btn btn-primary yc-roll"
          disabled={!myTurn || left <= 0 || (rolled && dice.every((_, i) => hold[i]))}
          onClick={() => myTurn && onAction({ type: "roll", hold: dice.map((_, i) => !!hold[i]) })}
        >
          ふる
          <small>あと{left}回</small>
        </button>
      </div>
      <MyBar
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={turn}
        scores={totals}
        unit="点"
        hint={hint}
        canResign={!disabled && !isOver(state)}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      />
    </div>
  );
}

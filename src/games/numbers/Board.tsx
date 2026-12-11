import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { LEN, MAX_GUESSES, ready, type Guess, type NumbersAction, type NumbersState } from "./rules";
import "./style.css";

function History({ list, title, seat }: { list: Guess[]; title: string; seat: number }) {
  return (
    <div className={`nb-history seat-c${seat}`}>
      <p className="nb-title">{title}</p>
      {/* 表の形：見出しは1回だけ。最大の12回分がいつも全部入る高さ（予想が増えても欄の大きさは変わらず、文字も切れない） */}
      <div className="nb-row nb-head" aria-hidden>
        <span>予想</span>
        <span>ヒット</span>
        <span>ブロー</span>
      </div>
      <ol className="nb-list">
        {list.length === 0 && <li className="kit-sub">まだありません</li>}
        {list.map((g, k) => (
          <li key={k} className={"nb-row" + (g.hit === LEN ? " is-hit" : "")} aria-label={`${g.digits.join("")}：${g.hit}ヒット ${g.blow}ブロー`}>
            <span className="nb-digits">{g.digits.join(" ")}</span>
            <b>{g.hit}</b>
            <b>{g.blow}</b>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Board({ state: s, myPlayer, onAction, disabled, playerLabels }: BoardProps<NumbersState, NumbersAction>) {
  const me = myPlayer ?? 0;
  const foe = 1 - me;
  const setting = !s.secrets[me];
  const both = ready(s);
  const over = s.winner !== null;
  const myTurn = !disabled && !over && (setting || (both && s.turn === me));
  const [digits, setDigits] = useState<number[]>([]);
  const guessCount = s.guesses[me].length;
  useEffect(() => setDigits([]), [guessCount, setting]);
  const tap = (d: number) => setDigits((x) => (x.includes(d) ? x.filter((y) => y !== d) : x.length < LEN ? [...x, d] : x));
  const actors = over ? [] : both ? [s.turn] : s.secrets.flatMap((x, i) => (x ? [] : [i]));
  // 下の欄は1行なので短く（何回めかは右の「○/12回」で分かる）
  const hint = setting ? "秘密の数を選んで「決める」" : both ? "相手の数を予想しよう" : "";
  return (
    <GameFrame
      className="numbers"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      notes={[0, 1].map((p) => (!both ? (s.secrets[p] ? "決めた" : "考え中") : `${s.guesses[p].length}/${MAX_GUESSES}回`))}
      hint={hint}
      canResign={false}
      onResign={() => undefined}
    >
      <div className="nb-secret">
        {playerLabels[me]}の秘密の数：<strong>{s.secrets[me] ? s.secrets[me]!.join(" ") : "まだ"}</strong>
      </div>
      {!setting && (
        <div className="nb-logs">
          <History list={s.guesses[me]} title={`${playerLabels[me]}の予想`} seat={me} />
          <History list={s.guesses[foe]} title={`${playerLabels[foe]}の予想`} seat={foe} />
        </div>
      )}
      {setting && <p className="kit-lead">1〜9から違う数字を3つ選んで、秘密の数を決めよう</p>}
      {!setting && !both && <p className="kit-lead">{playerLabels[foe]}が秘密の数を決めるのを待っています</p>}
      {myTurn && (
        <div className="kit-panel kit-center">
          {/* 選んだ数字と「これだ！」を1行に並べて、予想の表に高さを回す */}
          <div className="nb-entry">
            <div className="nb-slots">
              {Array.from({ length: LEN }, (_, k) => (
                <span key={k} className="nb-slot">
                  {digits[k] ?? ""}
                </span>
              ))}
            </div>
            <button
              type="button"
              className="kit-btn is-primary"
              style={{ minWidth: 110 }}
              disabled={digits.length !== LEN}
              onClick={() => onAction({ type: setting ? "secret" : "guess", digits })}
            >
              {setting ? "決める" : "これだ！"}
            </button>
          </div>
          <div className="nb-pad">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
              <button key={d} type="button" className={"kit-btn" + (digits.includes(d) ? " is-selected" : "")} onClick={() => tap(d)}>
                {d}
              </button>
            ))}
          </div>
        </div>
      )}
    </GameFrame>
  );
}

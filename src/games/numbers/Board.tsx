import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { LEN, MAX_GUESSES, ready, type Guess, type NumbersAction, type NumbersState } from "./rules";
import "./style.css";

function History({ list, title, seat }: { list: Guess[]; title: string; seat: number }) {
  return (
    <div className={`nb-history seat-c${seat}`}>
      <p className="nb-title">{title}</p>
      {/* 高さはいつも同じ（よそうが増えても欄は大きくならない。入りきらない分は中でスクロールし、新しいよそうが見える） */}
      <div className="nb-list">
        {list.length === 0 ? (
          <p className="kit-sub">まだありません</p>
        ) : (
          <ol>
            {/* 下から積む並べ方（column-reverse）なので、新しい順に置くと上から古い順に見える */}
            {list
              .map((g, k) => (
                <li key={k} className={g.hit === LEN ? "is-hit" : ""}>
                  <span className="nb-digits">{g.digits.join(" ")}</span>
                  <span className="nb-res">
                    <b>{g.hit}</b>ヒット <b>{g.blow}</b>ブロー
                  </span>
                </li>
              ))
              .reverse()}
          </ol>
        )}
      </div>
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
  const hint = setting ? "秘密の数を選んで「決める」" : both ? `相手の数をよそうして「これだ！」（${s.guesses[me].length + 1}/${MAX_GUESSES}回め）` : "";
  return (
    <GameFrame
      className="numbers"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      notes={[0, 1].map((p) => (!both ? (s.secrets[p] ? "決めた" : "考え中") : `${s.guesses[p].length}回`))}
      hint={hint}
      canResign={false}
      onResign={() => undefined}
    >
      <div className="nb-secret">
        {playerLabels[me]}の秘密の数：<strong>{s.secrets[me] ? s.secrets[me]!.join(" ") : "まだ"}</strong>
      </div>
      {!setting && (
        <div className="nb-logs">
          <History list={s.guesses[me]} title={`${playerLabels[me]}のよそう`} seat={me} />
          <History list={s.guesses[foe]} title={`${playerLabels[foe]}のよそう`} seat={foe} />
        </div>
      )}
      {setting && <p className="kit-lead">1〜9から違う数字を3つ選んで、秘密の数を決めよう</p>}
      {!setting && !both && <p className="kit-lead">{playerLabels[foe]}が秘密の数を決めるのを待っています</p>}
      {myTurn && (
        <div className="kit-panel kit-center">
          <div className="nb-slots">
            {Array.from({ length: LEN }, (_, k) => (
              <span key={k} className="nb-slot">
                {digits[k] ?? ""}
              </span>
            ))}
          </div>
          <div className="nb-pad">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
              <button key={d} type="button" className={"kit-btn" + (digits.includes(d) ? " is-selected" : "")} onClick={() => tap(d)}>
                {d}
              </button>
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
      )}
    </GameFrame>
  );
}

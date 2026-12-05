import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { isOver, lettersLeft, WORDS, type HangmanAction, type HangmanState } from "./rules";

export function Board(props: BoardProps<HangmanState, HangmanAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  const w = s.words[s.index];
  const left = lettersLeft(s);
  return (
    <GameFrame className="hangman" {...frame} scores={s.scores} unit="点" hint="文字を1つえらんでね">
      <p className="kit-sub">{isOver(s) ? "おわり" : `ことば ${s.index + 1} / ${WORDS}　ヒント：${w.kind}`}</p>
      {s.last && (
        <p className="kit-msg">
          {props.playerLabels[s.last.seat]}：「{s.last.letter}」→ {s.last.hits ? `${s.last.hits}こ あった！` : "なかった"}
        </p>
      )}
      {w && (
        <div className="kit-row" style={{ gap: 6, margin: "8px 0" }}>
          {[...w.word].map((c, k) => (
            <span key={k} style={{ width: 44, height: 52, display: "grid", placeItems: "center", fontSize: "1.7rem", fontWeight: 700, background: "#fff", borderRadius: 8, border: "3px solid #26324f" }}>
              {s.opened.includes(c) ? c : ""}
            </span>
          ))}
        </div>
      )}
      {!isOver(s) && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 6, width: "min(100cqw, 340px)" }}>
          {s.pools[s.index].map((c) => (
            <button key={c} type="button" className="kit-btn" style={{ fontSize: "1.3rem", padding: "8px 0", minWidth: 0, opacity: left.includes(c) ? 1 : 0.3 }} disabled={!myTurn || !left.includes(c)} onClick={() => props.onAction({ type: "letter", letter: c })}>
              {c}
            </button>
          ))}
        </div>
      )}
    </GameFrame>
  );
}

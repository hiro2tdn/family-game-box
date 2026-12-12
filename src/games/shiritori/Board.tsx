import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { COLS, colOf, exactFit, fits, isOver, MAX_HAND, playable, POOL, rowOf, ROWS, tailOf, type ShiritoriAction, type ShiritoriState } from "./rules";
import "./style.css";

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ShiritoriState, ShiritoriAction>) {
  const over = isOver(s);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : s.turn);
  const me = myPlayer ?? 0;
  const hand = s.hands[me] ?? [];
  const canPlay = myTurn && playable(s, me).length > 0;
  const tail = tailOf(s.word);
  // つながる字（同じ行と同じ段）
  const links = [...new Set([...(ROWS[rowOf(tail)] ?? ""), ...(COLS[colOf(tail)] ?? "")])];
  const last = s.last;
  const msg = !last
    ? "しりとりスタート"
    : last.fresh
      ? `だれも出せなかったので、新しい言葉「${last.fresh}」`
      : last.word
        ? `${playerLabels[last.seat]}「${last.word}」` + (last.exact ? "　ぴったり！もう1枚" : "")
        : `${playerLabels[last.seat]}は出せなくて1枚引いた`;
  const hint = !myTurn ? "" : s.again ? "もう1枚出せます（出さないなら「終わる」）" : canPlay ? "つながるカードを出そう" : "出せないので1枚引こう";
  return (
    <GameFrame className="shiritori" {...frame} scores={s.hands.map((h) => h.length)} unit="枚" hint={hint}>
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      <div className="sr-now">
        <span className="kit-sub">今の言葉（山札 {s.deck.length}枚）</span>
        <p className="sr-word">
          {s.word.slice(0, -1)}
          <strong>{s.word.slice(-1)}</strong>
        </p>
        <p className="sr-links" aria-label="つながる字">
          {links.map((c) => (
            <span key={c} className={"sr-link" + (c === tail ? " is-exact" : "")}>
              {c}
            </span>
          ))}
        </p>
      </div>
      <p className="kit-sub">{playerLabels[me]}の手札（ぴったりの字なら、もう1枚出せる）</p>
      <div className="sr-hand">
        {Array.from({ length: MAX_HAND }, (_, k) => {
          const c = hand[k];
          const w = c === undefined ? "" : POOL[c];
          const ok = myTurn && !!w && fits(s.word, w);
          return (
            <button
              key={k}
              type="button"
              className={"sr-card" + (w ? "" : " is-gone") + (ok ? " can" : "") + (ok && exactFit(s.word, w) ? " is-exact" : "")}
              disabled={!ok}
              onClick={() => c !== undefined && onAction({ type: "play", card: c })}
            >
              {w}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="kit-btn sr-draw"
        disabled={!myTurn || (!s.again && canPlay)}
        onClick={() => onAction(s.again ? { type: "end" } : { type: "draw" })}
      >
        {s.again ? "終わる" : "1枚引く"}
      </button>
    </GameFrame>
  );
}

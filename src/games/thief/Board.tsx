import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { ESCAPE, G, isOver, policeOf, REVEAL, stepsOf, thiefMoves, WALL, type ThiefAction, type ThiefState } from "./rules";
import "./style.css";

/** ドロボウの絵（目かくしの顔） */
function ThiefIcon({ ghost }: { ghost?: boolean }) {
  return (
    <svg viewBox="0 0 40 40" className={"tf-thief" + (ghost ? " is-ghost" : "")} aria-label={ghost ? "最後に見えた場所" : "ドロボウ"}>
      <circle cx="20" cy="20" r="17" fill="#f4d7b5" stroke="#26324f" strokeWidth="2.5" />
      <path d="M3 17 h34 v8 h-34z" fill="#26324f" />
      <circle cx="14" cy="21" r="2.5" fill="#fff" />
      <circle cx="26" cy="21" r="2.5" fill="#fff" />
      <path d="M8 31 q12 6 24 0" stroke="#26324f" strokeWidth="2.5" fill="none" />
    </svg>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ThiefState, ThiefAction>) {
  const over = isOver(s);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : s.turn);
  const iAmThief = myPlayer === s.thief;
  const showThief = iAmThief || over || myPlayer === null;
  const opts = !myTurn ? [] : iAmThief ? thiefMoves(s) : stepsOf(s.pos[myPlayer!]);
  const maybe = new Set(!iAmThief && !over ? s.maybe : []);
  const police = policeOf(s);
  const left = ESCAPE[s.players] - s.moves;
  const nextReveal = REVEAL.find((m) => m > s.moves);
  const roles = Array.from({ length: s.players }, (_, p) => (p === s.thief ? "ドロボウ" : "けいさつ"));
  const hint = iAmThief ? (opts.length ? "にげる道を選んでね" : "うごけない…") : "うごく道を選ぶか「止まる」";
  return (
    <GameFrame className="thief" {...frame} notes={roles} hint={hint}>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="(100cqh - 62px)"
        className="tf-board"
        cell={(i) => {
          if (WALL[i]) return { className: "is-wall tf-house" };
          const cops = police.filter((p) => s.pos[p] === i);
          const thiefHere = s.pos[s.thief] === i && showThief;
          const ghost = !showThief && s.seen.at === i;
          return {
            can: opts.includes(i),
            className: (maybe.has(i) ? "tf-maybe" : "") + (s.last && s.last.to === i && (s.last.seat !== s.thief || showThief) ? " is-last" : ""),
            content: (
              <span className="tf-stack">
                {thiefHere ? <ThiefIcon /> : ghost ? <ThiefIcon ghost /> : null}
                {cops.map((p) => (
                  <span key={p} className={`kit-piece tf-cop seat-c${p}`}>
                    警
                  </span>
                ))}
              </span>
            ),
          };
        }}
        onCell={(to) => onAction({ type: "move", to })}
      />
      {/* 盤の下の1段に、案内（左）と「止まる」（右） */}
      <div className="tf-bar">
        <div>
          <p className="kit-msg" aria-live="polite">
            {myPlayer === null ? "" : iAmThief ? "ドロボウ：にげきろう！" : "けいさつ：ドロボウをつかまえよう"}
          </p>
          <p className="kit-sub tf-info">
            にげきりまで あと{left}回
            {nextReveal && nextReveal <= ESCAPE[s.players] ? `・${nextReveal - s.moves}回うごいたら見える` : ""}
          </p>
        </div>
        <button
          type="button"
          className={"kit-btn tf-stay" + (myTurn && (!iAmThief || opts.length === 0) ? "" : " is-off")}
          disabled={!myTurn || (iAmThief && opts.length > 0)}
          onClick={() => onAction({ type: "stay" })}
        >
          {iAmThief ? "うごけない" : "止まる"}
        </button>
      </div>
    </GameFrame>
  );
}

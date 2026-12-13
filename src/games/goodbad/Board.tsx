import { facingMe } from "../../platform/kit/grid";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { usePieceMove } from "../../platform/ui/usePieceMove";
import { EACH, exitsOf, SIZE, stepsFrom, takenBad, takenGood, type GoodBadAction, type GoodBadState, type Piece } from "./rules";
import "./style.css";

const INK = "#26324f";

/** コマの絵。show=true のときだけ正体（いい子は輪っか、わるい子は角）を描く */
export function Kid({ seat, good, show }: { seat: number; good?: boolean; show: boolean }) {
  return (
    <svg className={`gb-kid seat-c${seat}`} viewBox="0 0 40 40" aria-hidden>
      {show && good && <ellipse cx="20" cy="6" rx="9" ry="3" fill="none" stroke="#f2c230" strokeWidth="2.6" />}
      {show && good === false && (
        <path d="M10 13 L8 4 L15 10 M30 13 L32 4 L25 10" fill="#d4463c" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      )}
      <path d="M7 36 V20 A13 13 0 0 1 33 20 V36 L28 32 L24 36 L20 32 L16 36 L12 32 Z" fill="var(--seat)" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="15" cy="20" r="2.6" fill={INK} />
      <circle cx="25" cy="20" r="2.6" fill={INK} />
      {show ? (
        good ? (
          <path d="M15 26 Q20 30 25 26" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        ) : (
          <path d="M14 27 L17 25 L20 27 L23 25 L26 27" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        )
      ) : (
        <path d="M17 27 H23" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
}

function Tray({ pieces, label }: { pieces: Piece[]; label: string }) {
  return (
    <div className="gb-tray" aria-label={label}>
      <span className="gb-tray-label">{label}</span>
      {Array.from({ length: EACH * 2 - 1 }, (_, k) => (
        <span key={k} className="gb-slot">
          {pieces[k] && <Kid seat={pieces[k].seat} good={pieces[k].good} show />}
        </span>
      ))}
    </div>
  );
}

export function Board(props: BoardProps<GoodBadState, GoodBadAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.over ? -1 : s.turn);
  const me = props.myPlayer === 1 ? 1 : 0;
  const them = 1 - me;
  const real = facingMe(me, SIZE * SIZE);
  const { sel, targets, canTap, tap } = usePieceMove({
    active: myTurn,
    resetKey: s.moves,
    targetsFrom: (i) => (s.board[i]?.seat === me ? stepsFrom(s, i).filter((t) => t >= 0) : []),
    onMove: (from, to) => props.onAction({ type: "move", from, to }),
  });
  const exits = myTurn ? s.board.flatMap((p, i) => (p?.seat === me && stepsFrom(s, i).includes(-1) ? [i] : [])) : [];
  const exitFrom = sel !== null && exits.includes(sel) ? sel : exits[0];
  const last = s.last;
  const reveal = s.over;
  const msg = last
    ? last.to === -1
      ? `${props.playerLabels[last.seat]}のいい子が外へ出た！`
      : last.took
        ? `${props.playerLabels[last.seat]}が${last.took.good ? "いい子" : "わるい子"}を取った！`
        : `${props.playerLabels[last.seat]}が動かしました`
    : "いい子は相手側の奥の角から外へ出せる";
  return (
    <GameFrame
      className="goodbad"
      {...frame}
      scores={[takenGood(s, 0), takenGood(s, 1)]}
      unit="いい子"
      notes={[0, 1].map((p) => `わるい子${takenBad(s, p)}`)}
      hint={sel !== null ? "動かすマスをタップ" : "動かすコマをタップ"}
    >
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      <Tray pieces={s.taken[them]} label={`${props.playerLabels[them]}が取った`} />
      <GridBoard
        cols={SIZE}
        rows={SIZE}
        fit="62cqh"
        className="gb-board"
        cell={(v) => {
          const i = real(v);
          const p = s.board[i];
          const exitMine = exitsOf(me).includes(i);
          const exitTheirs = exitsOf(them).includes(i);
          return {
            can: canTap(i),
            className:
              (exitMine ? "gb-exit-mine" : exitTheirs ? "gb-exit-theirs" : "") +
              (sel === i ? " is-selected" : "") +
              (last && (last.to === i || last.from === i) ? " is-last" : ""),
            label: p ? (p.seat === me ? (p.good ? "いい子" : "わるい子") : "相手のコマ") : undefined,
            content: p ? <Kid seat={p.seat} good={p.good} show={p.seat === me || reveal} /> : targets.has(i) ? <span className="kit-dot" /> : null,
          };
        }}
        onCell={(v) => tap(real(v))}
      />
      <Tray pieces={s.taken[me]} label={`${props.playerLabels[me]}が取った`} />
      <button
        type="button"
        className={"kit-btn is-primary gb-out" + (exits.length ? "" : " is-hidden")}
        disabled={!exits.length}
        onClick={() => exitFrom !== undefined && props.onAction({ type: "move", from: exitFrom, to: -1 })}
      >
        いい子を外へ出す
      </button>
    </GameFrame>
  );
}

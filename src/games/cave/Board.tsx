import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { actorsOf, DANGERS, DECK, EXPEDITIONS, isOver, type CaveAction, type CaveState } from "./rules";
import "./style.css";

/** 危険の絵（へび・落石・こうもり） */
function Danger({ kind }: { kind: number }) {
  return (
    <svg viewBox="0 0 40 40" className="cv-art" aria-hidden>
      {kind === 0 && (
        <>
          <path d="M6 30 C 12 18, 20 34, 26 22 S 30 10, 34 12" fill="none" stroke="#3a9a5c" strokeWidth="6" strokeLinecap="round" />
          <circle cx="34" cy="12" r="1.4" fill="#26324f" />
        </>
      )}
      {kind === 1 && (
        <>
          <path d="M8 32 L12 20 L22 16 L32 22 L34 32z" fill="#8a7f72" stroke="#26324f" strokeWidth="2" strokeLinejoin="round" />
          <path d="M16 10 L20 6 L24 10 L20 13z" fill="#8a7f72" stroke="#26324f" strokeWidth="1.6" />
        </>
      )}
      {kind === 2 && (
        <path d="M20 16 C 14 10, 6 12, 3 20 C 8 18, 10 22, 14 20 C 16 24, 18 24, 20 22 C 22 24, 24 24, 26 20 C 30 22, 32 18, 37 20 C 34 12, 26 10, 20 16z" fill="#5b4a7a" stroke="#26324f" strokeWidth="1.6" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function Card({ c }: { c: number | undefined }) {
  if (c === undefined) return <span className="cv-card is-empty" />;
  if (c > 0)
    return (
      <span className="cv-card is-gem" aria-label={`宝石${c}個`}>
        <svg viewBox="0 0 40 40" className="cv-art" aria-hidden>
          <path d="M12 8 H28 L34 16 L20 34 L6 16z" fill="#4fc1d8" stroke="#26324f" strokeWidth="2" strokeLinejoin="round" />
        </svg>
        <b>{c}</b>
      </span>
    );
  return (
    <span className="cv-card is-danger" aria-label={DANGERS[-c - 1]}>
      <Danger kind={-c - 1} />
    </span>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<CaveState, CaveAction>) {
  const over = isOver(s);
  const actors = actorsOf(s);
  const me = myPlayer ?? -1;
  const canAct = !disabled && actors.includes(me);
  const inside = s.inCave.filter((c) => c).length;
  const mine = me >= 0 ? s.picks[me] : null;
  const status = over ? "探検おしまい" : me < 0 ? "" : !s.inCave[me] ? "帰ったので、見ているだけ" : mine ? (mine === "go" ? "「進む」に決めた。みんなを待っています…" : "「帰る」に決めた。みんなを待っています…") : "進む？ 帰る？";
  return (
    <GameFrame
      className="cave"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      scores={s.banked}
      unit="個"
      notes={s.inCave.map((c, i) => (over ? undefined : !c ? "帰った" : s.picks[i] ? "決めた" : `中 ${s.carried[i]}個`))}
      hint="進むか帰るかを選んでね"
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        探検 {Math.min(s.exp + 1, EXPEDITIONS)} / {EXPEDITIONS}
      </p>
      <p className="kit-msg cv-log" aria-live="polite">{s.log}</p>
      <div className="cv-path" aria-label="めくったカード">
        {Array.from({ length: DECK.length }, (_, i) => (
          <Card key={i} c={s.path[i]} />
        ))}
      </div>
      <div className="kit-panel cv-info">
        <span>洞窟の中 <b>{over ? 0 : inside}人</b></span>
        <span>道に残った宝石 <b>{over ? 0 : s.onPath}個</b></span>
        <span>持っている宝石 <b>{me >= 0 ? s.carried[me] : 0}個</b></span>
      </div>
      <p className="kit-lead cv-status">{status}</p>
      <div className="cv-buttons">
        <button type="button" className="kit-btn is-big cv-go" disabled={!canAct} onClick={() => onAction({ type: "go" })}>
          進む
        </button>
        <button type="button" className="kit-btn is-big cv-home" disabled={!canAct} onClick={() => onAction({ type: "home" })}>
          帰る
        </button>
      </div>
    </GameFrame>
  );
}

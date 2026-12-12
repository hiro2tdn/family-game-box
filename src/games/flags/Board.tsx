import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { SUITS } from "../../platform/kit/cards";
import { PlayingCard } from "../../platform/ui/PlayingCard";
import { card, DRAWN, FLAGS, flagsOf, formOf, FORMS, movesOf, NEED, type FlagsAction, type FlagsState } from "./rules";
import "./style.css";
import { useCardPicks } from "../../platform/ui/useCardPicks";

/** はたの横に並べる小さなカード（マークと数） */
function Mini({ id }: { id: number }) {
  const c = card(id);
  const suit = SUITS[c.suit];
  return (
    <span className="fl-mini" style={{ color: suit.color }} aria-label={`${suit.name}の${c.rank}`}>
      <b>{c.rank}</b>
      {suit.mark}
    </span>
  );
}

export function Board(props: BoardProps<FlagsState, FlagsAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const foe = 1 - me;
  const moves = myTurn ? movesOf(s, me) : [];
  const playable = s.hands[me].filter((c) => moves.some((m) => m.type === "play" && m.card === c));
  const pick = useCardPicks({ among: playable, resetOn: [s.moves], max: 1 });
  const sel = pick.picked[0] ?? null;
  const canFlag = (f: number) => sel !== null && moves.some((m) => m.type === "play" && m.card === sel && m.flag === f);
  const formText = (ids: number[]) => (ids.length === NEED ? FORMS[formOf(ids).form] : "");
  return (
    <GameFrame
      className="flags"
      {...frame}
      scores={[flagsOf(s, 0), flagsOf(s, 1)]}
      unit="本"
      notes={[0, 1].map((p) => `手札 ${s.hands[p].length}`)}
      hint={sel !== null ? "出すはたをタップ" : "出すカードを選ぶ"}
    >
      <p className="kit-sub">山 残り{s.deck.length}枚・先に3本取ったら勝ち</p>
      <div className="fl-field">
        {Array.from({ length: FLAGS }, (_, f) => {
          const owner = s.owner[f];
          return (
            <button key={f} type="button" className={"fl-col" + (canFlag(f) ? " can" : "")} disabled={!canFlag(f)} onClick={() => sel !== null && props.onAction({ type: "play", card: sel, flag: f })}>
              <div className="fl-side is-foe">
                {s.lines[f][foe].map((c) => (
                  <Mini key={c} id={c} />
                ))}
                <small>{formText(s.lines[f][foe])}</small>
              </div>
              <div className={"fl-flag" + (owner >= 0 ? ` seat-c${owner} is-taken` : owner === DRAWN ? " is-drawn" : "") + (owner === foe ? " is-far" : "")}>
                <svg viewBox="0 0 20 20" aria-hidden>
                  <path d="M5 2 V19" stroke="#26324f" strokeWidth="1.6" />
                  <path d="M5.8 3 L17 6.5 L5.8 10z" className="fl-cloth" />
                </svg>
                {owner === DRAWN && <small>引き分け</small>}
              </div>
              <div className="fl-side is-me">
                {s.lines[f][me].map((c) => (
                  <Mini key={c} id={c} />
                ))}
                <small>{formText(s.lines[f][me])}</small>
              </div>
            </button>
          );
        })}
      </div>
      <div className="fl-hand">
        {s.hands[me].map((c) => (
          <PlayingCard key={c} card={card(c)} can={playable.includes(c)} picked={sel === c} onClick={() => pick.toggle(c)} />
        ))}
      </div>
      {myTurn && moves[0]?.type === "pass" && (
        <button type="button" className="kit-btn" onClick={() => props.onAction({ type: "pass" })}>
          出せるところがないのでパス
        </button>
      )}
    </GameFrame>
  );
}

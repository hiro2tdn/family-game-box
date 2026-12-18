import { cardOf, SUITS } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { useCardPicks } from "../../platform/ui/useCardPicks";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { actorsOf, canLayoff, HAND, isMeld, type RummyAction, type RummyState } from "./rules";

/**
 * 組の見た目（短く。ボタンの幅は決まっているので、付け足しても長くならないようにする）：
 * 同じマークの続きはマークと両はし（例：♣6〜9）、同じ数は数と枚数（例：7×3。1枚なら 7）
 */
function meldText(m: number[]) {
  const cs = m.map((id) => cardOf(id));
  const ranks = cs.map((c) => c.rank);
  if (ranks.every((r) => r === ranks[0])) return cs.length > 1 ? `${ranks[0]}×${cs.length}` : `${ranks[0]}`;
  // 12・13・1 のように、1 が 13 のあとに続くこともある
  const order = ranks.map((r) => (r === 1 && ranks.includes(13) ? 14 : r));
  const hi = Math.max(...order);
  return `${SUITS[cs[0].suit].mark}${Math.min(...order)}〜${hi === 14 ? 1 : hi}`;
}

/** 組のボタンの幅（一番長い「♣10〜13」が入る幅） */
const MELD_W = 60;

export function Board(props: BoardProps<RummyState, RummyAction>) {
  const s = props.state;
  const me = props.myPlayer;
  const actors = actorsOf(s);
  const canAct = !props.disabled && me !== null && actors.includes(me);
  const hand = me !== null ? s.hands[me] : [];
  const { picked, toggle, clear } = useCardPicks({ among: hand, resetOn: [s.phase, s.turn] });
  const play = canAct && s.phase === "play";
  const top = s.discard[s.discard.length - 1];
  const one = picked.length === 1 ? picked[0] : null;
  const canLay = play && one !== null && me !== null && s.melds[me].length > 0;
  const last = s.last;
  const msg = last
    ? `${props.playerLabels[last.seat]}が${{ pon: "ポン！", meld: "組を出した", layoff: "組に付けた", discard: `${cardOf(last.ids[0]).rank} を捨てた` }[last.what]}`
    : "引いて、出して、捨てる";
  return (
    <GameFrame
      className="rummy"
      labels={props.playerLabels}
      myPlayer={me}
      turn={s.over || s.phase === "pon" ? -1 : s.turn}
      actors={s.phase === "pon" ? actors : undefined}
      scores={s.hands.map((h) => h.length)}
      unit="枚"
      hint={s.phase === "pon" ? (canAct ? `${top !== undefined ? cardOf(top).rank : ""} をポンする？` : "ポンを待っています") : s.phase === "draw" ? "山札か捨て札から引いてね" : "組を出す・付ける、1枚捨てる"}
      canResign={!props.disabled && !s.over}
      onResign={() => me !== null && props.onResign(me)}
    >
      <p className="kit-msg" aria-live="polite">{msg}</p>
      <div className="kit-table-area" style={{ width: "min(100cqw, 340px)" }}>
        <div className="kit-row" style={{ gap: 12, alignItems: "center" }}>
          <button type="button" className="kit-btn" style={{ minWidth: 120 }} disabled={!canAct || s.phase !== "draw"} onClick={() => props.onAction({ type: "draw", from: "stock" })}>
            山札（{s.stock.length}）
          </button>
          {top !== undefined ? (
            <PlayingCard card={cardOf(top)} small can={canAct && s.phase === "draw"} onClick={canAct && s.phase === "draw" ? () => props.onAction({ type: "draw", from: "discard" }) : undefined} />
          ) : (
            <PlayingCard card={null} small label="捨て札" />
          )}
        </div>
        {/* 出した組：席ごとに1行（まだ出していない席の行も場所を取っておく。長くなったら横にスクロール）。手札を1枚選ぶと、付けられる組を押せる */}
        <div style={{ display: "grid", gridTemplateRows: `repeat(${s.melds.length}, 22px)`, gap: 2, marginTop: 6, width: "100%" }}>
          {s.melds.map((ms, i) => (
            <div key={i} className={`seat-c${i}`} style={{ display: "flex", gap: 4, alignItems: "center", overflowX: "auto", whiteSpace: "nowrap", visibility: ms.length ? "visible" : "hidden" }}>
              <span className="seat-dot" style={{ display: "inline-block", flex: "none", width: 9, height: 9 }} />
              {ms.map((m, k) => {
                const ok = canLay && canLayoff(m, one!);
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={!ok}
                    aria-label={`${props.playerLabels[i]}の組 ${meldText(m)}`}
                    onClick={() => {
                      props.onAction({ type: "layoff", id: one!, seat: i, meld: k });
                      clear();
                    }}
                    style={{
                      flex: "none",
                      width: MELD_W,
                      textAlign: "center",
                      background: "#fff",
                      color: "var(--ink)",
                      border: ok ? "2px solid #f1c40f" : "2px solid transparent",
                      borderRadius: 4,
                      padding: "0 4px",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      lineHeight: "16px",
                    }}
                  >
                    {meldText(m)}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      {me !== null && <CardRow most={HAND + 1} ids={hand} cardOf={(id) => cardOf(id)} can={() => play} picked={picked} onPick={toggle} />}
      <div className="kit-row" style={{ visibility: play || (canAct && s.phase === "pon") ? "visible" : "hidden" }}>
        {s.phase === "pon" ? (
          <>
            <button type="button" className="kit-btn is-primary" style={{ minWidth: 100 }} onClick={() => props.onAction({ type: "pon" })}>
              ポン
            </button>
            <button type="button" className="kit-btn" style={{ minWidth: 100 }} onClick={() => props.onAction({ type: "skip" })}>
              しない
            </button>
          </>
        ) : (
          <>
            <button type="button" className="kit-btn is-primary" style={{ minWidth: 100 }} disabled={!isMeld(picked)} onClick={() => { props.onAction({ type: "meld", ids: picked }); clear(); }}>
              出す
            </button>
            <button
              type="button"
              className="kit-btn"
              style={{ minWidth: 100 }}
              disabled={one === null || (one === s.tookDiscard && hand.length > 1)}
              onClick={() => { props.onAction({ type: "discard", id: one! }); clear(); }}
            >
              捨てる
            </button>
          </>
        )}
      </div>
    </GameFrame>
  );
}

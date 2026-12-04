import { useEffect, useMemo, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { sound } from "../../platform/sound";
import mugioIcon from "../inuneko/icons/mugio.svg?url";
import mameshibaIcon from "../inuneko/icons/mameshiba.svg?url";
import munchkinIcon from "../inuneko/icons/munchkin.svg?url";
import {
  actorPos,
  CARD_DEFS,
  cannotPlay,
  CPU_SYMBOLS,
  kindOf,
  needsGive,
  posOfSeat,
  renderText,
  targetsFor,
  visibleLog,
} from "./engine";
import type { CardKind, MugioAction, MugioState, Player } from "./types";

/** CPU の手が1つずつ見えるように、記録を少しずつ出す間隔（ミリ秒） */
const REVEAL_MS = 750;

const HUMAN_ICONS = [mameshibaIcon, munchkinIcon];

function Avatar({ player }: { player: Player }) {
  return player.seat !== null ? (
    <img className="mg-avatar" src={HUMAN_ICONS[player.seat]} alt="" aria-hidden />
  ) : (
    <span className="mg-avatar mg-avatar-cpu" aria-hidden>
      {CPU_SYMBOLS[player.name] ?? "🙂"}
    </span>
  );
}

function CardFace({ kind, small }: { kind: CardKind; small?: boolean }) {
  const def = CARD_DEFS[kind];
  return (
    <span className={`mg-card mg-tone-${def.tone}` + (small ? " mg-card-small" : "")}>
      {kind === "mugio" ? (
        <img className="mg-card-art" src={mugioIcon} alt="" aria-hidden />
      ) : (
        <span className="mg-card-symbol" aria-hidden>{def.symbol}</span>
      )}
      <span className="mg-card-name">{def.name}</span>
    </span>
  );
}

function Resign({ onResign }: { onResign: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="hand-resign">
      {confirming ? (
        <>
          <span>投了する？</span>
          <button className="btn btn-danger btn-small" onClick={() => { setConfirming(false); onResign(); }}>はい</button>
          <button className="btn btn-quiet btn-small" onClick={() => setConfirming(false)}>やめる</button>
        </>
      ) : (
        <button className="btn-text" onClick={() => setConfirming(true)}>投了</button>
      )}
    </div>
  );
}

export function Board({ state, myPlayer, onAction, onResign, disabled }: BoardProps<MugioState, MugioAction>) {
  const me = myPlayer === null ? actorPos(state) : posOfSeat(state, myPlayer);
  const n = state.players.length;
  const name = (pos: number) => renderText(state, `@${pos}`, me);

  // ---- 記録を1行ずつ出す（CPU が何をしたか追えるように） ----
  const lines = useMemo(() => visibleLog(state, me), [state, me]);
  const [shown, setShown] = useState(() => {
    // まだだれも操作していない新しいゲームなら、配ったところから順に見せる
    const humanActed = state.log.some((l) => l.by !== undefined && state.players[l.by].seat !== null);
    return humanActed || state.result ? lines.length : 1;
  });
  useEffect(() => {
    if (shown > lines.length) {
      setShown(1); // 新しいゲームになった
      return;
    }
    if (shown === lines.length) return;
    const next = lines[shown];
    const id = window.setTimeout(
      () => {
        if (next?.card && next.by !== me) sound.move();
        setShown((k) => k + 1);
      },
      // 自分が出したカードはすぐ出す
      next?.by === me ? 0 : REVEAL_MS,
    );
    return () => window.clearTimeout(id);
  }, [shown, lines, me]);
  const catchingUp = shown < lines.length && !state.result;
  const visible = state.result ? lines : lines.slice(0, shown);

  const logRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [visible.length]);

  // ---- 自分の操作 ----
  const actor = actorPos(state);
  const myTurn = !disabled && !state.result && !catchingUp && actor === me;
  const choosing = myTurn && state.pending !== null;
  const [selected, setSelected] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [give, setGive] = useState<number | null>(null);

  // 局面が変わったら、えらびかけを消す
  const stamp = `${state.log.length}:${state.pending ? "p" : ""}`;
  useEffect(() => {
    setSelected(null);
    setTarget(null);
    setGive(null);
  }, [stamp]);

  const myHand = state.players[me]?.hand ?? [];
  const selKind = selected !== null ? kindOf(state, selected) : null;
  const selDef = selKind ? CARD_DEFS[selKind] : null;
  const why = selected !== null && !choosing ? cannotPlay(state, me, selected) : null;
  const wantGive = selected !== null && !choosing && needsGive(state, me, selected, target ?? undefined);
  const ready =
    selected !== null &&
    (choosing || (!why && (!selDef?.target || target !== null) && (!wantGive || (give !== null && give !== selected))));

  function submit() {
    if (!ready || selected === null) return;
    if (choosing) onAction({ type: "choose", card: selected });
    else
      onAction({
        type: "play",
        card: selected,
        target: selDef?.target ? (target ?? undefined) : undefined,
        give: wantGive ? (give ?? undefined) : undefined,
      });
  }

  // ---- 案内 ----
  let prompt: string;
  if (state.result) prompt = state.result.how === "escaped" ? "むぎおは踊る！" : "むぎお、見つかっちゃった";
  else if (catchingUp) prompt = "…";
  else if (choosing && state.pending?.kind === "trade") prompt = `${name(state.pending.actor)}ととりかえっこ：渡すカードをえらんでね`;
  else if (choosing) prompt = `みんなでパス：${name((me + 1) % n)}に渡すカードをえらんでね`;
  else if (myTurn) prompt = "あなたの番：出すカードをえらんでね";
  else if (state.pending) prompt = `${name(actor)}が渡すカードをえらんでいます`;
  else prompt = `${name(actor)}の番です`;

  // 自分の次の人から順に並べる（番のまわる順）
  const others = Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n);
  const holder = state.result?.holder ?? null;

  return (
    <div className="mg">
      <ul className="mg-players" aria-label="ほかの人">
        {others.map((pos, i) => {
          const p = state.players[pos];
          const active = !state.result && !catchingUp && actor === pos;
          return (
            <li key={pos} className={"mg-player" + (active ? " active" : "") + (holder === pos ? " holder" : "")}>
              <Avatar player={p} />
              <span className="mg-player-text">
                <strong>{p.name}</strong>
                <span>
                  <span className="mg-backs" aria-label={`手札 ${p.hand.length}枚`}>
                    {state.result ? (
                      p.hand.map((c) => <CardFace key={c} kind={kindOf(state, c)} small />)
                    ) : (
                      <>
                        <span className="mg-back" aria-hidden />
                        <span className="mg-back-count">×{p.hand.length}</span>
                      </>
                    )}
                  </span>
                  {p.seat === null ? "CPU" : ""}
                </span>
              </span>
              {i === 0 && <span className="mg-next">次の人</span>}
              {p.ally && <span className="mg-tag">なかま</span>}
            </li>
          );
        })}
      </ul>

      <ol className="mg-log" ref={logRef} aria-live="polite">
        {visible.map((l, i) => (
          <li key={i} className={(l.to ? "mg-secret" : "") + (i === visible.length - 1 ? " mg-new" : "")}>
            {l.card && <CardFace kind={l.card} small />}
            <span>
              {l.to && <span className="mg-secret-mark">ないしょ</span>}
              {renderText(state, l.text, me)}
            </span>
          </li>
        ))}
      </ol>

      <div className={"mg-me" + (myTurn ? " active" : "")}>
        <div className="mg-me-head">
          {state.result?.how === "escaped" ? (
            <img className="mg-dance" src={mugioIcon} alt="" aria-hidden />
          ) : (
            <Avatar player={state.players[me]} />
          )}
          <strong className="mg-prompt" aria-live="polite">{prompt}</strong>
          {state.players[me]?.ally && <span className="mg-tag">なかま</span>}
          {!state.result && myPlayer !== null && <Resign onResign={() => onResign(myPlayer)} />}
        </div>

        {selDef && selKind && (
          <div className="mg-detail">
            <p className="mg-detail-text">
              <strong>{selDef.name}</strong>
              {choosing ? "　このカードを渡します" : `　${selDef.text}`}
            </p>
            {myTurn && !choosing && why && <p className="mg-why">{why}</p>}
            {myTurn && !choosing && !why && selDef.target && (
              <div className="mg-pick" role="group" aria-label="指名する人">
                <span>だれに？</span>
                {targetsFor(state, me).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={"mg-chip" + (target === t ? " is-selected" : "")}
                    aria-pressed={target === t}
                    onClick={() => setTarget(t)}
                  >
                    {state.players[t].name}
                  </button>
                ))}
              </div>
            )}
            {myTurn && !choosing && !why && wantGive && (
              <div className="mg-pick" role="group" aria-label="渡すカード">
                <span>渡すカード</span>
                {myHand
                  .filter((c) => c !== selected)
                  .map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={"mg-chip" + (give === c ? " is-selected" : "")}
                      aria-pressed={give === c}
                      onClick={() => setGive(c)}
                    >
                      {CARD_DEFS[kindOf(state, c)].name}
                    </button>
                  ))}
              </div>
            )}
            {myTurn && (
              <button className="btn btn-primary mg-go" disabled={!ready} onClick={submit}>
                {choosing ? "これを渡す" : "出す"}
              </button>
            )}
          </div>
        )}

        <div className="mg-hand" role="group" aria-label="あなたの手札">
          {myHand.map((c) => {
            const dim = myTurn && !choosing && cannotPlay(state, me, c) !== null;
            return (
              <button
                key={c}
                type="button"
                className={"mg-hand-card" + (selected === c ? " selected" : "") + (dim ? " dim" : "")}
                aria-pressed={selected === c}
                onClick={() => {
                  setSelected(selected === c ? null : c);
                  setTarget(null);
                  setGive(null);
                }}
              >
                <CardFace kind={kindOf(state, c)} />
              </button>
            );
          })}
          {myHand.length === 0 && <p className="mg-empty">手札はもうありません</p>}
        </div>
      </div>
    </div>
  );
}

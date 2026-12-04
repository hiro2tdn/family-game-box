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
  HUMAN_SYMBOLS,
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
  if (player.seat !== null && HUMAN_ICONS[player.seat]) {
    return <img className="mg-avatar" src={HUMAN_ICONS[player.seat]} alt="" aria-hidden />;
  }
  return (
    <span className="mg-avatar mg-avatar-cpu" aria-hidden>
      {(player.seat !== null ? HUMAN_SYMBOLS[player.seat] : CPU_SYMBOLS[player.name]) || "🙂"}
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

/** カードの説明（このゲームに入っているカードと枚数、勝ち方） */
function Guide({ state, focus, onClose }: { state: MugioState; focus: CardKind | null; onClose: () => void }) {
  const counts = new Map<CardKind, number>();
  for (const k of state.cards) counts.set(k, (counts.get(k) ?? 0) + 1);
  const focusRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "center" });
  }, [focus]);
  return (
    <div className="mg-guide" role="dialog" aria-label="カードの説明">
      <div className="mg-guide-head">
        <strong>カードの説明</strong>
        <button className="btn btn-primary btn-small" onClick={onClose}>とじる</button>
      </div>
      <div className="mg-guide-body">
        <ul className="mg-guide-rules">
          <li>「むぎお」を持っている人が、むぎおをかくしている人です。</li>
          <li><strong>むぎおチームの勝ち</strong>：「むぎお」を最後の1枚として出せたとき。持っていた人と「むぎおの味方」を出した人が勝ち。</li>
          <li><strong>当てた側の勝ち</strong>：「ずばり当てる」「1枚くんくん」でむぎおを持っている人を当てたとき。むぎおチーム以外のみんなが勝ち。</li>
          <li>自分の番には、手札を1枚出します。カードは動くので、むぎおが自分の手元に来ることもあります。</li>
        </ul>
        <ul className="mg-guide-cards">
          {(Object.keys(CARD_DEFS) as CardKind[])
            .filter((k) => counts.has(k))
            .map((k) => (
              <li key={k} ref={k === focus ? focusRef : undefined} className={k === focus ? "is-focus" : ""}>
                <span className="mg-guide-card"><CardFace kind={k} /></span>
                <span>
                  <strong>{CARD_DEFS[k].name}</strong>
                  <span className="mg-guide-count">×{counts.get(k)}</span>
                  <br />
                  {CARD_DEFS[k].text}
                </span>
              </li>
            ))}
        </ul>
      </div>
    </div>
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

  // カードの説明：新しいゲームの始めに一度出す。手札・テーブルのカードからも開ける
  const [guide, setGuide] = useState<{ focus: CardKind | null } | null>(() =>
    shown === 1 && lines.length > 0 ? { focus: null } : null,
  );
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
  else if (choosing && state.pending?.kind === "trade") prompt = `${name(state.pending.actor)}と1枚こうかん：渡すカードをえらんでね`;
  else if (choosing) prompt = `みんな次へ1枚：${name((me + 1) % n)}に渡すカードをえらんでね`;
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
              {p.ally && <span className="mg-tag">味方</span>}
            </li>
          );
        })}
      </ul>

      <ol className="mg-log" ref={logRef} aria-live="polite">
        {visible.map((l, i) => (
          <li key={i} className={(l.to ? "mg-secret" : "") + (i === visible.length - 1 ? " mg-new" : "")}>
            {l.card && (
              <button type="button" className="mg-log-card" aria-label={`${CARD_DEFS[l.card].name}の説明`} onClick={() => setGuide({ focus: l.card! })}>
                <CardFace kind={l.card} small />
              </button>
            )}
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
          {state.players[me]?.ally && <span className="mg-tag">味方</span>}
          <button type="button" className="btn-text mg-help" onClick={() => setGuide({ focus: selKind })}>カードの説明</button>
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

      {guide && <Guide state={state} focus={guide.focus} onClose={() => setGuide(null)} />}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { sound } from "../../platform/sound";
import { CARD_ART, CPU_ART, HUMAN_ART } from "./art";
import {
  actorPos,
  CARD_DEFS,
  cannotPlay,
  HUMAN_NAMES,
  kindOf,
  needsGive,
  posOfSeat,
  renderText,
  targetsFor,
  visibleLog,
} from "./engine";
import type { CardKind, LogLine, MugioAction, MugioState, Player } from "./types";
import "./style.css";

/** 他の人の番を1つずつ見せる間隔（ミリ秒）。何が起きたか目で追えるように */
const REVEAL_MS = 1600;

/** 1人の番のまとまり（出したカードと、その結果の記録） */
interface Turn {
  by?: number;
  card?: CardKind;
  target?: number;
  /** 出したことを書いた行より後の記録（結果・内緒で分かったこと） */
  lines: LogLine[];
}

/** 記録を番ごとにまとめる（番の人が書かれた行から、次の番の行の前まで） */
function groupTurns(lines: LogLine[]): Turn[] {
  const turns: Turn[] = [];
  for (const l of lines) {
    if (l.by !== undefined || turns.length === 0) {
      turns.push(
        l.by !== undefined
          ? { by: l.by, card: l.card, target: l.target, lines: l.card ? [] : [l] }
          : { lines: [l] },
      );
    } else turns[turns.length - 1].lines.push(l);
  }
  return turns;
}

const mugioIcon = CARD_ART.mugio;

function Avatar({ player }: { player: Player }) {
  // 動物の名前（既定の名前）ならその動物の絵。自分で入れた名前なら席ごとの絵
  const named = HUMAN_NAMES.indexOf(player.name);
  const src = player.seat === null ? CPU_ART[player.name] : HUMAN_ART[named >= 0 ? named : player.seat];
  return <img className="mg-avatar" src={src} alt="" aria-hidden />;
}

function CardFace({ kind, small }: { kind: CardKind; small?: boolean }) {
  const def = CARD_DEFS[kind];
  // 長い名前は「|」の所でだけ折り返す（カードの幅からはみ出さないように）
  const parts = def.label.split("|");
  return (
    <span className={`mg-card mg-tone-${def.tone}` + (small ? " mg-card-small" : "")}>
      <img className="mg-card-art" src={CARD_ART[kind]} alt="" aria-hidden />
      <span className="mg-card-name">
        {parts.map((p, i) => (
          <span key={i}>
            {i > 0 && <wbr />}
            {p}
          </span>
        ))}
      </span>
    </span>
  );
}

/** 今は出せないカードに添える短い札（詳しい理由はタップで出る） */
function dimLabel(kind: CardKind): string | null {
  if (kind === "mugio") return "最後の1枚で";
  if (kind === "found" || kind === "sniff") return "2周目から";
  return null;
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
        <button className="btn btn-primary btn-small" onClick={onClose}>閉じる</button>
      </div>
      <div className="mg-guide-body">
        <ul className="mg-guide-rules">
          <li>「むぎお」を持っている人が、むぎおを隠している人です。</li>
          <li><strong>むぎおチームの勝ち</strong>：「むぎお」を最後の1枚として出せたとき。持っていた人と「むぎおの味方」を出した人が勝ち。</li>
          <li><strong>当てた側の勝ち</strong>：「ずばり当てる」「1枚くんくん」でむぎおを持っている人を当てたとき。むぎおチーム以外のみんなが勝ち。</li>
          <li>自分の番には、手札を1枚出します。カードは動くので、むぎおが自分の手元に来ることもあります。</li>
          <li>入っているカードは毎回変わります。今回のゲームに入っているカードと枚数は下の通りです。</li>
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

export function Board({ state, myPlayer, onAction, disabled }: BoardProps<MugioState, MugioAction>) {
  const me = myPlayer === null ? actorPos(state) : posOfSeat(state, myPlayer);
  const n = state.players.length;
  const name = (pos: number) => renderText(state, `@${pos}`, me);
  const text = (t: string) => renderText(state, t, me);

  // ---- 番ごとに1つずつ見せる（CPU が何をしたか追えるように） ----
  const lines = useMemo(() => visibleLog(state, me), [state, me]);
  const turns = useMemo(() => groupTurns(lines), [lines]);
  const [shown, setShown] = useState(() => {
    // まだ誰も操作していない新しいゲームなら、配ったところから順に見せる
    const humanActed = state.log.some((l) => l.by !== undefined && state.players[l.by].seat !== null);
    return humanActed || state.result ? turns.length : 1;
  });
  useEffect(() => {
    if (shown > turns.length) {
      setShown(1); // 新しいゲームになった
      setKnown(new Set(state.players[me]?.hand ?? []));
      return;
    }
    if (shown === turns.length) return;
    const next = turns[shown];
    const id = window.setTimeout(
      () => {
        if (next?.card && next.by !== me) sound.move();
        setShown((k) => k + 1);
      },
      // 自分が出したカードはすぐ出す
      next?.by === me ? 0 : REVEAL_MS,
    );
    return () => window.clearTimeout(id);
  }, [shown, turns, me]);
  const catchingUp = shown < turns.length && !state.result;
  const seen = state.result ? turns : turns.slice(0, shown);
  const now = seen[seen.length - 1];
  // それぞれの人が最後に出したカード
  const lastCard = new Map<number, CardKind>();
  for (const t of seen) if (t.by !== undefined && t.card) lastCard.set(t.by, t.card);

  // カードの説明：新しいゲームの始めに一度出す。手札・テーブルのカードからも開ける
  const [guide, setGuide] = useState<{ focus: CardKind | null } | null>(() =>
    shown === 1 && turns.length > 0 ? { focus: null } : null,
  );

  // ---- 自分の操作 ----
  const actor = actorPos(state);
  const myTurn = !disabled && !state.result && !catchingUp && actor === me;
  const choosing = myTurn && state.pending !== null;
  const [selected, setSelected] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [give, setGive] = useState<number | null>(null);

  // 局面が変わったら、選びかけを消す
  const stamp = `${state.log.length}:${state.pending ? "p" : ""}`;
  useEffect(() => {
    setSelected(null);
    setTarget(null);
    setGive(null);
  }, [stamp]);

  const myHand = state.players[me]?.hand ?? [];
  // もらったカードに「NEW」を付ける：自分が最後に操作したときの手札と比べる
  const [known, setKnown] = useState<Set<number>>(() => new Set(myHand));
  const isFresh = (c: number) => !known.has(c) && !catchingUp;
  // 自分が今どちらのチームか
  const holdsMugio = myHand.some((c) => kindOf(state, c) === "mugio");
  const myAlly = state.players[me]?.ally ?? false;
  const role = holdsMugio
    ? { cls: "mugio", text: "むぎおを隠しています（むぎおチーム）" }
    : myAlly
      ? { cls: "mugio", text: "むぎおの味方（むぎおチーム）" }
      : { cls: "hunt", text: "むぎおを探す側" };
  const selKind = selected !== null ? kindOf(state, selected) : null;
  const selDef = selKind ? CARD_DEFS[selKind] : null;
  const why = selected !== null && !choosing ? cannotPlay(state, me, selected) : null;
  const wantGive = selected !== null && !choosing && needsGive(state, me, selected, target ?? undefined);
  const ready =
    selected !== null &&
    (choosing || (!why && (!selDef?.target || target !== null) && (!wantGive || (give !== null && give !== selected))));

  function submit() {
    if (!ready || selected === null) return;
    setKnown(new Set(myHand));
    if (choosing) onAction({ type: "choose", card: selected });
    else
      onAction({
        type: "play",
        card: selected,
        target: selDef?.target ? (target ?? undefined) : undefined,
        give: wantGive ? (give ?? undefined) : undefined,
      });
  }

  const pickingTarget = myTurn && !choosing && !why && !!selDef?.target;
  const targets = pickingTarget ? targetsFor(state, me) : [];

  // ---- 案内 ----
  // 席の札で「番」を付ける人：見せている途中ならその番の人、そうでなければ今操作が要る人
  const turnPos = state.result ? null : catchingUp ? (now?.by ?? null) : actor;
  let prompt: string;
  if (state.result) prompt = state.result.how === "escaped" ? "むぎおは踊る！" : "むぎお、見つかっちゃった";
  else if (catchingUp) prompt = turnPos !== null && turnPos !== me ? `${name(turnPos)}の番…` : "…";
  else if (choosing && state.pending?.kind === "trade") prompt = `${name(state.pending.actor)}と1枚交換：渡すカードを選んでね`;
  else if (choosing) prompt = `みんな次へ1枚：${name((me + 1) % n)}に渡すカードを選んでね`;
  else if (myTurn) prompt = "あなたの番：出すカードを選んでね";
  else if (state.pending) prompt = `${name(actor)}が渡すカードを選んでいます`;
  else prompt = `${name(actor)}の番です`;

  // 自分から番の回る順に並べる
  const order = Array.from({ length: n }, (_, i) => (me + i) % n);
  const holder = state.result?.holder ?? null;

  const cardButton = (kind: CardKind, small?: boolean) => (
    <button type="button" className="mg-card-btn" aria-label={`${CARD_DEFS[kind].name}の説明`} onClick={() => setGuide({ focus: kind })}>
      <CardFace kind={kind} small={small} />
    </button>
  );
  const who = (pos: number) => (
    <span className="mg-who">
      <Avatar player={state.players[pos]} />
      <span>{name(pos)}</span>
    </span>
  );
  const secretLine = (l: LogLine, i: number) => (
    <p key={i} className="mg-secret">
      <span className="mg-secret-mark">内緒</span>
      {text(l.text)}
    </p>
  );

  return (
    <div className="mg">
      <ol className="mg-seats" aria-label="番の順" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {order.map((pos) => {
          const p = state.players[pos];
          const pickable = targets.includes(pos);
          const last = lastCard.get(pos);
          return (
            <li
              key={pos}
              className={
                "mg-seat" +
                (pos === me ? " is-me" : "") +
                (turnPos === pos ? " active" : "") +
                (now?.target === pos && catchingUp ? " targeted" : "") +
                (holder === pos ? " holder" : "") +
                (pickable ? " pickable" : "") +
                (pickable && target === pos ? " is-target" : "")
              }
              onClick={pickable ? () => setTarget(pos) : undefined}
            >
              {turnPos === pos && <span className="mg-turn-mark">番</span>}
              {p.ally && <span className="mg-tag">味方</span>}
              <Avatar player={p} />
              <strong className="mg-seat-name">{pos === me ? "あなた" : p.name}</strong>
              <span className="mg-seat-hand">
                <span aria-label={`手札 ${p.hand.length}枚`}>
                  <span className="mg-back" aria-hidden />×{p.hand.length}
                </span>
                {last && (
                  <span className={`mg-seat-last mg-tone-${CARD_DEFS[last].tone}`} aria-label={`さっき出した：${CARD_DEFS[last].name}`}>
                    <img src={CARD_ART[last]} alt="" aria-hidden />
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mg-table">
        {now && (
          <section key={seen.length} className={"mg-now" + (now.by === me ? " is-mine" : "")} aria-live="polite">
            {now.by !== undefined && (
              <div className="mg-now-play">
                {who(now.by)}
                {now.card ? cardButton(now.card) : <span className="mg-now-skip">とばし</span>}
                {now.target !== undefined && (
                  <>
                    <span className="mg-now-arrow" aria-label="指名">→</span>
                    {who(now.target)}
                  </>
                )}
              </div>
            )}
            {now.lines.map((l, i) => (l.to ? secretLine(l, i) : <p key={i} className="mg-now-text">{text(l.text)}</p>))}
          </section>
        )}

        {state.result && (
          <section className="mg-hands" aria-label="みんなの手札">
            {order.map((pos) => (
              <div key={pos} className={"mg-hands-row" + (holder === pos ? " holder" : "")}>
                {who(pos)}
                <span className="mg-hands-cards">
                  {state.players[pos].hand.map((c) => (
                    <CardFace key={c} kind={kindOf(state, c)} small />
                  ))}
                  {state.players[pos].hand.length === 0 && "なし"}
                </span>
              </div>
            ))}
          </section>
        )}

        {seen.length > 1 && (
          <ol className="mg-history" aria-label="これまで">
            {seen
              .slice(0, -1)
              .map((t, i) => (
                <li key={i}>
                  {t.by === undefined ? (
                    t.lines.filter((l) => !l.to).map((l, j) => <p key={j} className="mg-history-text">{text(l.text)}</p>)
                  ) : (
                    <div className="mg-history-play">
                      {who(t.by)}
                      {t.card ? cardButton(t.card, true) : <span className="mg-history-text">とばし</span>}
                      {t.target !== undefined && (
                        <>
                          <span aria-label="指名">→</span>
                          {who(t.target)}
                        </>
                      )}
                    </div>
                  )}
                  {t.lines.filter((l) => l.to).map(secretLine)}
                </li>
              ))
              .reverse()}
          </ol>
        )}
      </div>

      <div className={"mg-me" + (myTurn ? " active" : "")}>
        <div className="mg-me-head">
          {state.result?.how === "escaped" ? (
            <img className="mg-dance" src={mugioIcon} alt="" aria-hidden />
          ) : (
            <Avatar player={state.players[me]} />
          )}
          <span className="mg-prompt-box">
            <strong className="mg-prompt" aria-live="polite">{prompt}</strong>
            {!state.result && <span className={`mg-role mg-role-${role.cls}`}>{role.text}</span>}
          </span>
          <button type="button" className="btn-text mg-help" onClick={() => setGuide({ focus: selKind })}>カードの説明</button>
        </div>

        {selDef && selKind && (
          <div className="mg-detail">
            <p className="mg-detail-text">
              <strong>{selDef.name}</strong>
              {choosing ? "　このカードを渡します" : `　${selDef.text}`}
            </p>
            {myTurn && !choosing && why && <p className="mg-why">{why}</p>}
            {pickingTarget && (
              <div className="mg-pick" role="group" aria-label="指名する人">
                <span>誰に？</span>
                {targets.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={"mg-chip" + (target === t ? " is-selected" : "")}
                    aria-pressed={target === t}
                    onClick={() => setTarget(t)}
                  >
                    <Avatar player={state.players[t]} />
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
                      <CardFace kind={kindOf(state, c)} small />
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
            const label = dim ? dimLabel(kindOf(state, c)) : null;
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
                {isFresh(c) && <span className="mg-fresh">NEW</span>}
                {label && <span className="mg-dim-label">{label}</span>}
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

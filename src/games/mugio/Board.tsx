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
  rewindView,
  targetsFor,
  visibleLog,
} from "./engine";
import type { CardKind, LogLine, MugioAction, MugioState, Player } from "./types";
import "./style.css";

/** 他の人の番を1つずつ見せる間隔（ミリ秒）。何が起きたか目で追えるように */
const REVEAL_MS = 2000;
/** カードが動いた番は長めに見せる（誰から誰へ動いたか追えるように） */
const MOVE_MS = 3200;

/** 1人の番のまとまり（出したカードと、その結果の記録） */
interface Turn {
  by?: number;
  card?: CardKind;
  target?: number;
  /** 出したことを書いた行より後の記録（結果・内緒で分かったこと） */
  lines: LogLine[];
  /** 内緒の記録の最後の行の次の位置（見えている記録の中での。内緒がなければ 0） */
  secretEnd: number;
}

/** 記録を番ごとにまとめる（番の人が書かれた行から、次の番の行の前まで） */
function groupTurns(lines: LogLine[]): Turn[] {
  const turns: Turn[] = [];
  lines.forEach((l, i) => {
    if (l.by !== undefined || turns.length === 0) {
      turns.push(
        l.by !== undefined
          ? { by: l.by, card: l.card, target: l.target, lines: l.card ? [] : [l], secretEnd: 0 }
          : { lines: [l], secretEnd: 0 },
      );
    } else turns[turns.length - 1].lines.push(l);
    if (l.to) turns[turns.length - 1].secretEnd = i + 1;
  });
  return turns;
}

/** 番のまとまりを、記録の行に戻す（巻き戻しに使う） */
const turnLines = (t: Turn): LogLine[] => [{ text: "", by: t.by, card: t.card }, ...t.lines];

/** 番の中で動いたカード（誰から誰へ） */
const movesOf = (t: Turn | undefined): [number, number][] => t?.lines.flatMap((l) => l.moves ?? []) ?? [];

/** 「こっそり分かったこと」の言い方（出したカードごと） */
function showsLabel(card: CardKind | undefined): string {
  if (card === "sniff") return "の手札から1枚";
  if (card === "secret") return "がむぎおを持っている";
  return "の手札";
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
  // 内緒で分かったこと（見えている記録のこの位置まで）は「わかった」を押して確かめた
  const [acked, setAcked] = useState(() => (shown === turns.length ? lines.length : 0));
  const now = turns[Math.min(shown, turns.length) - 1] as Turn | undefined;
  // 内緒で分かったことがある番は、「わかった」を押すまで次へ進めない
  const waiting = shown < turns.length && (now?.secretEnd ?? 0) > acked;
  useEffect(() => {
    if (shown > turns.length) {
      // 新しいゲームになった
      setShown(1);
      setAcked(0);
      setMarks({});
      setKnown(new Set(state.players[me]?.hand ?? []));
      return;
    }
    if (shown === turns.length || waiting) return;
    const next = turns[shown];
    const id = window.setTimeout(
      () => {
        if (next?.card && next.by !== me) sound.move();
        setShown((k) => k + 1);
      },
      // 自分が出したカードはすぐ出す。カードが動いた番は長めに
      next?.by === me ? 0 : movesOf(now).length ? MOVE_MS : REVEAL_MS,
    );
    return () => window.clearTimeout(id);
  }, [shown, turns, me, waiting]);
  const catchingUp = shown < turns.length;
  /** 次の番へ（「わかった」「次へ」） */
  function advance() {
    if (!catchingUp) return;
    setAcked((a) => Math.max(a, now?.secretEnd ?? 0));
    const next = turns[shown];
    if (next?.card && next.by !== me) sound.move();
    setShown((k) => k + 1);
  }
  const seen = turns.slice(0, shown);
  // 結果は、最後の番まで見せてから出す
  const result = catchingUp ? null : state.result;
  // まだ見せていない番の分を巻き戻した、手札の枚数と自分の手札（場面を出すまで手札が変わらないように）
  const view = useMemo(
    () => rewindView(state, me, turns.slice(Math.min(shown, turns.length)).flatMap(turnLines)),
    [state, me, turns, shown],
  );
  const nowMoves = movesOf(now);
  const moved = new Set(nowMoves.flat());
  // 交換（2人の間で1枚ずつ）か、みんなで回すか
  const isPair =
    nowMoves.length === 2 && nowMoves[0][0] === nowMoves[1][1] && nowMoves[0][1] === nowMoves[1][0];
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

  const myHand = view.hand;
  // もらったカードに「NEW」を付ける：自分が最後に操作したときの手札と比べる
  const [known, setKnown] = useState<Set<number>>(() => new Set(myHand));
  const isFresh = (c: number) => !known.has(c);
  // 席のメモ（むぎおがいそう「？」・いなさそう「×」）。自分だけに見える
  const [marks, setMarks] = useState<Record<number, "sus" | "no">>({});
  const cycleMark = (pos: number) =>
    setMarks((m) => {
      const next = { ...m };
      if (!m[pos]) next[pos] = "sus";
      else if (m[pos] === "sus") next[pos] = "no";
      else delete next[pos];
      return next;
    });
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
    setAcked(lines.length);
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
  const turnPos = result ? null : catchingUp ? (now?.by ?? null) : state.result ? null : actor;
  let prompt: string;
  if (result) prompt = result.how === "escaped" ? "むぎおは踊る！" : "むぎお、見つかっちゃった";
  else if (waiting) prompt = "こっそり分かったことを見たら「わかった」";
  else if (catchingUp) prompt = turnPos !== null && turnPos !== me ? `${name(turnPos)}の番…` : "…";
  else if (choosing && state.pending?.kind === "trade") prompt = `${name(state.pending.actor)}と1枚交換：渡すカードを選んでね`;
  else if (choosing) prompt = `みんな次へ1枚：${name((me + 1) % n)}に渡すカードを選んでね`;
  else if (myTurn) prompt = "あなたの番：出すカードを選んでね";
  else if (state.pending) prompt = `${name(actor)}が渡すカードを選んでいます`;
  else prompt = `${name(actor)}の番です`;

  // 自分から番の回る順に並べる
  const order = Array.from({ length: n }, (_, i) => (me + i) % n);
  const holder = result?.holder ?? null;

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
  const mini = (pos: number) => (
    <span className="mg-mini">
      <Avatar player={state.players[pos]} />
      <span>{name(pos)}</span>
    </span>
  );
  /** 内緒で分かったこと。見た手札・渡したカードともらったカードは、カードの絵で出す */
  const secretLine = (l: LogLine, i: number, card?: CardKind, small?: boolean) => {
    const face = (k: CardKind, key?: number) => (
      <span key={key} className={small ? "mg-secret-small" : "mg-secret-card"}>
        <CardFace kind={k} small={small} />
      </span>
    );
    const sw = l.swap;
    return (
      <div key={i} className="mg-secret">
        <span className="mg-secret-mark">内緒</span>
        {l.shows ? (
          <span className="mg-secret-row">
            {mini(l.shows.who)}
            <span>{showsLabel(card)}</span>
            {l.shows.cards.length ? l.shows.cards.map((k, j) => face(k, j)) : <span>なし</span>}
          </span>
        ) : sw ? (
          <>
            {sw.gave !== undefined && sw.to !== undefined && (
              <span className="mg-secret-row">
                <span>{card === "lottery" ? "引かれた" : "渡した"}</span>
                {face(kindOf(state, sw.gave))}
                <span className="mg-secret-arrow">→</span>
                {mini(sw.to)}
              </span>
            )}
            {sw.got !== undefined && sw.from !== undefined && (
              <span className="mg-secret-row">
                <span>{card === "lottery" ? "引いた" : "もらった"}</span>
                {face(kindOf(state, sw.got))}
                <span className="mg-secret-arrow">←</span>
                {mini(sw.from)}
              </span>
            )}
          </>
        ) : (
          text(l.text)
        )}
      </div>
    );
  };

  /** カードの動き（誰から誰へ）。交換は ⇄、みんなで回すときは番の順につなげる */
  const flow = () => {
    if (!nowMoves.length) return null;
    if (isPair) {
      return (
        <div className="mg-flow" aria-label="カードの動き">
          {mini(nowMoves[0][0])}
          <span className="mg-flow-pair" aria-hidden>
            <span className="mg-flow-arrow" />
            <span className="mg-flow-arrow is-back" />
          </span>
          {mini(nowMoves[0][1])}
        </div>
      );
    }
    // 自分から番の順に並べて、つながるところはつなげる
    const rank = (p: number) => (p - me + n) % n;
    const sorted = [...nowMoves].sort((a, b) => rank(a[0]) - rank(b[0]));
    const chains: number[][] = [];
    for (const [from, to] of sorted) {
      const last = chains[chains.length - 1];
      if (last && last[last.length - 1] === from) last.push(to);
      else chains.push([from, to]);
    }
    return (
      <div className="mg-flow" aria-label="カードの動き">
        {chains.map((c, i) => (
          <span key={i} className="mg-flow-chain">
            {c.map((p, j) => (
              <span key={j} className="mg-flow-step">
                {j > 0 && <span className="mg-flow-arrow" aria-hidden />}
                {mini(p)}
              </span>
            ))}
          </span>
        ))}
      </div>
    );
  };

  return (
    <div className="mg">
      <ol
        className={"mg-seats" + (nowMoves.length && !isPair ? " flowing" : "")}
        aria-label="番の順"
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {order.map((pos) => {
          const p = state.players[pos];
          const pickable = targets.includes(pos);
          const markable = !pickable && pos !== me && !result;
          const last = lastCard.get(pos);
          const mark = marks[pos];
          return (
            <li
              key={pos}
              className={
                "mg-seat" +
                (pos === me ? " is-me" : "") +
                (turnPos === pos ? " active" : "") +
                (now?.target === pos && catchingUp ? " targeted" : "") +
                (holder === pos ? " holder" : "") +
                (moved.has(pos) ? " moved" : "") +
                (pickable ? " pickable" : "") +
                (pickable && target === pos ? " is-target" : "")
              }
              onClick={pickable ? () => setTarget(pos) : markable ? () => cycleMark(pos) : undefined}
            >
              {turnPos === pos && <span className="mg-turn-mark">番</span>}
              {p.ally && <span className="mg-tag">味方</span>}
              {mark && !result && (
                <span className={`mg-mark mg-mark-${mark}`} aria-label={mark === "sus" ? "メモ：あやしい" : "メモ：ちがう"}>
                  {mark === "sus" ? "？" : "×"}
                </span>
              )}
              <Avatar player={p} />
              <strong className="mg-seat-name">{pos === me ? "あなた" : p.name}</strong>
              <span className="mg-seat-hand">
                <span aria-label={`手札 ${view.counts[pos]}枚`}>
                  <span className="mg-back" aria-hidden />×{view.counts[pos]}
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
      {!result && Object.keys(marks).length === 0 && targets.length === 0 && (
        <p className="mg-mark-hint">席をタップしてメモ：？＝あやしい ×＝ちがう（自分だけ）</p>
      )}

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
            {now.lines.map((l, i) =>
              l.to ? (
                secretLine(l, i, now.card)
              ) : (
                <div key={i}>
                  <p className="mg-now-text">{text(l.text)}</p>
                  {l.moves && flow()}
                </div>
              ),
            )}
            {catchingUp && (
              <div className="mg-now-foot">
                {waiting ? (
                  <button type="button" className="btn btn-primary btn-small" onClick={advance}>わかった</button>
                ) : (
                  <button type="button" className="btn-text mg-next" onClick={advance}>次へ ›</button>
                )}
              </div>
            )}
          </section>
        )}

        {result && (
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
                  {t.lines.filter((l) => l.to).map((l, j) => secretLine(l, j, t.card, true))}
                </li>
              ))
              .reverse()}
          </ol>
        )}
      </div>

      <div className={"mg-me" + (myTurn ? " active" : "")}>
        <div className="mg-me-head">
          {result?.how === "escaped" ? (
            <img className="mg-dance" src={mugioIcon} alt="" aria-hidden />
          ) : (
            <Avatar player={state.players[me]} />
          )}
          <span className="mg-prompt-box">
            <strong className="mg-prompt" aria-live="polite">{prompt}</strong>
            {!result && <span className={`mg-role mg-role-${role.cls}`}>{role.text}</span>}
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

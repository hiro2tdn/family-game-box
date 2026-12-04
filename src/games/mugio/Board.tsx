import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { BoardProps } from "../../platform/types";
import { sound } from "../../platform/sound";
import { CARD_ART, CPU_ART, HUMAN_ART } from "./art";
import {
  actorPos,
  canGiveMugio,
  giveChoices,
  CARD_DEFS,
  cannotPlay,
  HUMAN_NAMES,
  kindOf,
  knownCards,
  posOfSeat,
  renderText,
  rewindView,
  targetsFor,
} from "./engine";
import type { CardKind, LogLine, MugioAction, MugioState, Player } from "./types";
import "./style.css";

/** 他の人の番を1つずつ見せる間隔（ミリ秒）。何が起きたか目で追えるように */
const REVEAL_MS = 2000;
/** カードが動いた番は長めに見せる（誰から誰へ動いたか追えるように） */
const MOVE_MS = 3200;
/** 出したカードがテーブルへ飛ぶ時間 */
const PLAY_FLY_MS = 600;
/** 動くカードが人から人へ飛ぶ時間 */
const MOVE_FLY_MS = 1000;
/** 飛ぶカードの大きさ */
const FLY_W = 40;
const FLY_H = 56;

/** 飛んでいるカード（.mg の中での位置） */
interface Flight {
  key: string;
  /** 飛び立つ元のカード（飛んでいる間は隠す） */
  src: Element | null;
  /** 表で飛ばすなら種類。分からないカードは裏 */
  kind: CardKind | null;
  x: number;
  y: number;
  dx: number;
  dy: number;
  delay: number;
  dur: number;
}

/** 1人の番のまとまり（出したカードと、その結果の記録） */
interface Turn {
  by?: number;
  card?: CardKind;
  target?: number;
  /** 出したことを書いた行より後の記録（結果・内緒で分かったこと） */
  lines: LogLine[];
  /** この番の最初の行の、記録全体での位置 */
  start: number;
  /** lines のそれぞれの、記録全体での位置 */
  idx: number[];
  /** 出したカードの番号 */
  played?: number;
}

/** 記録を番ごとにまとめる（番の人が書かれた行から、次の番の行の前まで）。me に見える行だけ */
function groupTurns(log: LogLine[], me: number): Turn[] {
  const turns: Turn[] = [];
  log.forEach((l, i) => {
    if (l.to && !l.to.includes(me)) return;
    if (l.by !== undefined || turns.length === 0) {
      turns.push(
        l.by !== undefined
          ? { by: l.by, card: l.card, target: l.target, played: l.played, lines: l.card ? [] : [l], idx: l.card ? [] : [i], start: i }
          : { lines: [l], idx: [i], start: i },
      );
    } else {
      turns[turns.length - 1].lines.push(l);
      turns[turns.length - 1].idx.push(i);
    }
  });
  return turns;
}

/** 番のまとまりを、記録の行に戻す（巻き戻しに使う） */
const turnLines = (t: Turn): LogLine[] => [{ text: "", by: t.by, card: t.card, played: t.played }, ...t.lines];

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
          <li>ほかの人の手札は、「手札全部見る」で見たり、自分が渡したりして持っていると分かっているカードだけ表になります（その人が分からないカードを手放すと、また裏になります）。自分のカードの下の顔は、そのカードを持っていると知っている人です。</li>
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

export function Board({ state, myPlayer, onAction, disabled, onBusyChange }: BoardProps<MugioState, MugioAction>) {
  const me = myPlayer === null ? actorPos(state) : posOfSeat(state, myPlayer);
  const n = state.players.length;
  const name = (pos: number) => renderText(state, `@${pos}`, me);
  const text = (t: string) => renderText(state, t, me);

  // ---- 番ごとに1つずつ見せる（CPU が何をしたか追えるように） ----
  const turns = useMemo(() => groupTurns(state.log, me), [state, me]);
  const [shown, setShown] = useState(() => {
    // まだ誰も操作していない新しいゲームなら、配ったところから順に見せる
    // （最初の「スタート」は自動で出すので、人が操作したことにはしない）
    const humanActed = state.log.some((l) => l.by !== undefined && l.card !== "start" && state.players[l.by].seat !== null);
    return humanActed || state.result ? turns.length : 1;
  });
  const now = turns[Math.min(shown, turns.length) - 1] as Turn | undefined;
  useEffect(() => {
    if (shown > turns.length) {
      // 新しいゲームになった
      setShown(1);
      setFresh(new Set(state.players[me]?.hand ?? []));
      return;
    }
    if (shown === turns.length) return;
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
  }, [shown, turns, me]);
  const catchingUp = shown < turns.length;
  /** 待たずに次の番へ */
  function advance() {
    if (!catchingUp) return;
    const next = turns[shown];
    if (next?.card && next.by !== me) sound.move();
    setShown((k) => k + 1);
  }
  const seen = turns.slice(0, shown);
  // 結果は、最後の番まで見せてから出す
  const result = catchingUp ? null : state.result;
  // 見せている所まで（記録全体での位置）
  const cut = catchingUp ? turns[shown].start : state.log.length;
  // まだ見せていない番の分を巻き戻した、手札の枚数と自分の手札（場面を出すまで手札が変わらないように）
  // カードが飛んでいる間は、その分も巻き戻して前の手札のまま出す（着いたら変わる）
  const [anim, setAnim] = useState<{ lines: LogLine[]; cut: number; play: boolean; flights: Flight[] | null } | null>(null);
  const viewCut = anim ? Math.min(cut, anim.cut) : cut;
  const view = useMemo(
    () =>
      rewindView(state, me, [...(anim?.lines ?? []), ...turns.slice(Math.min(shown, turns.length)).flatMap(turnLines)]),
    [state, me, turns, shown, anim],
  );
  // 自分から見て、他の人が持っていると分かっているカード
  const iKnow = useMemo(() => knownCards(state, me, viewCut), [state, me, viewCut]);
  // 自分のカードを、誰が知っているか（カード番号 → 知っている人）。同じ種類は区別しないので種類で合わせる
  const knowers = useMemo(() => {
    const map = new Map<number, number[]>();
    for (let v = 0; v < n; v++) {
      if (v === me) continue;
      const kinds = knownCards(state, v, viewCut)[me].map((c) => kindOf(state, c));
      for (const c of view.hand) {
        const at = kinds.indexOf(kindOf(state, c));
        if (at < 0) continue;
        kinds.splice(at, 1);
        map.set(c, [...(map.get(c) ?? []), v]);
      }
    }
    return map;
  }, [state, me, viewCut, n, view.hand]);

  const nowMoves = movesOf(now);
  const moved = new Set(nowMoves.flat());
  // 交換（2人の間で1枚ずつ）か、みんなで回すか
  const isPair =
    nowMoves.length === 2 && nowMoves[0][0] === nowMoves[1][1] && nowMoves[0][1] === nowMoves[1][0];
  // それぞれの人が最後に出したカード
  const lastCard = new Map<number, CardKind>();
  for (const t of seen) if (t.by !== undefined && t.card) lastCard.set(t.by, t.card);

  // ---- カードが飛ぶ動き（出したカードはテーブルへ、動いたカードは人から人へ） ----
  const rootRef = useRef<HTMLDivElement>(null);
  const prevShown = useRef<{ seen: number; moves: number } | null>(null);
  const animKey = `${seen.length}:${nowMoves.length}`;
  // 1. 新しい番が出た（または、番の中でカードが動いた）ら、その分を巻き戻した前の手札で出し直す
  useLayoutEffect(() => {
    const prev = prevShown.current;
    prevShown.current = { seen: seen.length, moves: nowMoves.length };
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!prev || reduce || !now) return;
    const newTurn = seen.length > prev.seen;
    if (newTurn && now.card && now.by !== undefined) {
      setAnim({ lines: turnLines(now), cut: now.start, play: true, flights: null });
    } else if (nowMoves.length > 0 && (newTurn || prev.moves === 0)) {
      const at = now.lines.findIndex((l) => l.moves);
      setAnim({ lines: now.lines.filter((l) => l.moves || l.swap), cut: now.idx[at], play: false, flights: null });
    } else setAnim(null);
  }, [animKey]);
  // 2. 前の手札で出し直したら、場所を測って飛ばすカードを決める
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!anim || anim.flights || !root || !now) return;
    const base = root.getBoundingClientRect();
    type Pt = { x: number; y: number; el?: Element | null } | null;
    const center = (el: Element | null | undefined): Pt => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top };
    };
    const handOf = (pos: number) =>
      root.querySelector(pos === me ? ".mg-hand" : `[data-pos="${pos}"] .mg-seat-hand`);
    const from = (pos: number, card?: number): Pt => {
      const el =
        card !== undefined
          ? root.querySelector(pos === me ? `.mg-hand [data-card="${card}"]` : `[data-pos="${pos}"] [data-card="${card}"]`)
          : null;
      const h = handOf(pos);
      const src = el ?? (pos === me ? null : h?.lastElementChild?.classList.contains("mg-seat-none") ? null : h?.lastElementChild);
      const c = center(src ?? h);
      return c && { ...c, el: src };
    };
    const to = (pos: number): Pt => {
      const h = handOf(pos);
      if (!h || pos === me) return center(h);
      const last = h.lastElementChild;
      const r = (last && !last.classList.contains("mg-seat-none") ? last : h).getBoundingClientRect();
      const x = last && last !== h && !last.classList.contains("mg-seat-none") ? r.right + 4 + FLY_W / 2 : r.left + FLY_W / 2;
      return { x: x - base.left, y: r.top + r.height / 2 - base.top };
    };
    const flights: Flight[] = [];
    const add = (key: string, kind: CardKind | null, a: Pt, b: Pt, delay: number, dur: number) => {
      if (!a || !b) return;
      flights.push({ key, src: a.el ?? null, kind, x: a.x - FLY_W / 2, y: a.y - FLY_H / 2, dx: b.x - a.x, dy: b.y - a.y, delay, dur });
    };
    let t = 0;
    if (anim.play && now.by !== undefined && now.card) {
      add("play", now.card, from(now.by, now.played), center(root.querySelector(".mg-now-card")), 0, PLAY_FLY_MS);
      t = PLAY_FLY_MS;
    }
    const sw = now.lines.find((l) => l.swap && l.to?.includes(me))?.swap;
    nowMoves.forEach(([a, b], i) => {
      const card = a === me ? sw?.gave : b === me ? sw?.got : undefined;
      add(`m${i}`, card !== undefined ? kindOf(state, card) : null, from(a, a === me ? card : undefined), to(b), t + 100, MOVE_FLY_MS);
    });
    setAnim({ ...anim, flights });
  }, [anim]);
  // 3. 飛び終わったら、今の手札で出す
  useEffect(() => {
    if (!anim?.flights) return;
    const total = Math.max(0, ...anim.flights.map((f) => f.delay + f.dur));
    // 飛び立ったら、元のカードを隠す（終わったら戻す）
    const hidden = anim.flights.filter((f) => f.src instanceof HTMLElement).map((f) => f.src as HTMLElement);
    const timers = anim.flights.map((f) =>
      window.setTimeout(() => {
        if (f.src instanceof HTMLElement) f.src.style.visibility = "hidden";
      }, f.delay + 40),
    );
    const id = window.setTimeout(() => setAnim(null), total + 60);
    return () => {
      window.clearTimeout(id);
      timers.forEach((t) => window.clearTimeout(t));
      hidden.forEach((el) => (el.style.visibility = ""));
    };
  }, [anim]);

  // 番を順に見せている間とカードが飛んでいる間は、基盤に結果を待ってもらう
  const busy = catchingUp || anim !== null;
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);

  // カードの説明：新しいゲームの始めに一度出す。手札・テーブルのカードからも開ける
  const [guide, setGuide] = useState<{ focus: CardKind | null } | null>(() =>
    shown === 1 && turns.length > 0 ? { focus: null } : null,
  );

  // ---- 自分の操作 ----
  const actor = actorPos(state);
  const myTurn = !disabled && !state.result && !catchingUp && actor === me;
  const [selected, setSelected] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  // 1枚交換で渡すカード
  const [give, setGive] = useState<number | null>(null);
  // むぎおを持っていてみんな前へ1枚を出すとき、むぎおを渡すか
  const [giveMugio, setGiveMugio] = useState(false);

  // 局面が変わったら、選びかけを消す
  const stamp = `${state.log.length}`;
  useEffect(() => {
    setSelected(null);
    setTarget(null);
    setGive(null);
    setGiveMugio(false);
  }, [stamp]);

  const myHand = view.hand;
  // もらったカードに「NEW」を付ける：自分が最後に操作したときの手札と比べる
  const [fresh, setFresh] = useState<Set<number>>(() => new Set(myHand));
  const isFresh = (c: number) => !fresh.has(c);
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
  const why = selected !== null ? cannotPlay(state, me, selected) : null;
  // 1枚交換：渡すカードを選ぶ（相手に手札がなければ交換しないので選ばない）
  const giveOpts = myTurn && !why && selected !== null ? giveChoices(state, me, selected) : [];
  const needGive = giveOpts.length > 0 && !(target !== null && state.players[target].hand.length === 0);
  const ready = selected !== null && !why && (!selDef?.target || target !== null) && (!needGive || give !== null);

  function submit() {
    if (!ready || selected === null) return;
    setFresh(new Set(myHand));
    onAction({
      type: "play",
      card: selected,
      target: selDef?.target ? (target ?? undefined) : undefined,
      give: needGive ? (give ?? undefined) : undefined,
      giveMugio: askMugio ? giveMugio : undefined,
    });
  }

  const pickingTarget = myTurn && !why && !!selDef?.target;
  const askMugio = myTurn && !why && selected !== null && canGiveMugio(state, me, selected);
  const targets = pickingTarget ? targetsFor(state, me) : [];

  // ---- 案内 ----
  // 「番」を付ける人：見せている途中ならその番の人、そうでなければ今操作が要る人
  const turnPos = result ? null : catchingUp ? (now?.by ?? null) : state.result ? null : actor;
  let prompt: string;
  if (result) prompt = result.how === "escaped" ? "むぎおは踊る！" : "むぎお、見つかっちゃった";
  else if (catchingUp) prompt = turnPos !== null && turnPos !== me ? `${name(turnPos)}の番…` : "…";
  else if (myTurn) prompt = "あなたの番：出すカードを選んでね";
  else prompt = `${name(actor)}の番です`;

  // 他の人を、自分の次から番の回る順に並べる（いちばん下の人の次が自分）
  const others = Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n);
  const holder = result?.holder ?? null;
  const anyKnown = myHand.some((c) => knowers.has(c));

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
            {l.shows.cards.length ? l.shows.cards.map((c, j) => face(kindOf(state, c), j)) : <span>なし</span>}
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

  /** カードの動き（誰から誰へ）。交換は2人の間の行き来、みんなで回すときは番の順につなげる */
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
    // 自分から番の順に、渡す人から受け取る人へたどってつなげる（逆回りでもつながる）
    const rank = (p: number) => (p - me + n) % n;
    const next = new Map(nowMoves);
    const receivers = new Set(nowMoves.map(([, to]) => to));
    const starts = [...next.keys()].sort((a, b) => (receivers.has(a) ? 1 : 0) - (receivers.has(b) ? 1 : 0) || rank(a) - rank(b));
    const used = new Set<number>();
    const chains: number[][] = [];
    for (const start of starts) {
      if (used.has(start)) continue;
      const c = [start];
      for (let p = start; next.has(p) && !used.has(p); ) {
        used.add(p);
        p = next.get(p)!;
        c.push(p);
      }
      chains.push(c);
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
    <div className="mg" ref={rootRef}>
      <ol className="mg-seats" aria-label="ほかの人（上から番の順。いちばん下の人の次があなた）">
        {others.map((pos) => {
          const p = state.players[pos];
          const pickable = targets.includes(pos);
          const last = lastCard.get(pos);
          // 終わったら全部表。それまでは分かっているカードだけ表にする
          const faces = result ? p.hand : iKnow[pos];
          const backs = result ? 0 : Math.max(0, view.counts[pos] - faces.length);
          return (
            <li
              key={pos}
              data-pos={pos}
              className={
                "mg-seat" +
                (turnPos === pos ? " active" : "") +
                (now?.target === pos && catchingUp ? " targeted" : "") +
                (holder === pos ? " holder" : "") +
                (moved.has(pos) ? " moved" : "") +
                (pickable ? " pickable" : "") +
                (pickable && target === pos ? " is-target" : "")
              }
              onClick={pickable ? () => setTarget(pos) : undefined}
            >
              <span className="mg-seat-who">
                <Avatar player={p} />
                <span className="mg-seat-name">
                  <strong>{p.name}</strong>
                  <span className="mg-seat-tags">
                    {turnPos === pos && <span className="mg-turn-mark">番</span>}
                    {p.ally && <span className="mg-tag">味方</span>}
                    {last && (
                      <span className={`mg-seat-last mg-tone-${CARD_DEFS[last].tone}`} aria-label={`さっき出した：${CARD_DEFS[last].name}`}>
                        <img src={CARD_ART[last]} alt="" aria-hidden />
                      </span>
                    )}
                  </span>
                </span>
              </span>
              <span className="mg-seat-hand" aria-label={`手札 ${view.counts[pos]}枚`}>
                {faces.map((c) => (
                  <span key={c} data-card={c} className="mg-seat-card is-known">
                    <CardFace kind={kindOf(state, c)} />
                  </span>
                ))}
                {Array.from({ length: backs }, (_, i) => (
                  <span key={`b${i}`} className="mg-seat-card mg-card-back" aria-hidden />
                ))}
                {view.counts[pos] === 0 && <span className="mg-seat-none">手札なし</span>}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mg-table">
        {now && (
          <section
            key={seen.length}
            className={"mg-now" + (now.by === me ? " is-mine" : "") + (anim?.play ? " arriving" : "")}
            aria-live="polite"
          >
            {now.by !== undefined && (
              <div className="mg-now-play">
                {who(now.by)}
                {now.card ? <span className="mg-now-card">{cardButton(now.card)}</span> : <span className="mg-now-skip">とばし</span>}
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
                  {!l.quiet && <p className="mg-now-text">{text(l.text)}</p>}
                  {l.moves && flow()}
                </div>
              ),
            )}
            {catchingUp && (
              <div className="mg-now-foot">
                <button type="button" className="btn-text mg-next" onClick={advance}>次へ ›</button>
              </div>
            )}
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

      <div className={"mg-me" + (myTurn ? " active" : "") + (moved.has(me) ? " moved" : "") + (holder === me ? " holder" : "")}>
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
              {`　${selDef.text}`}
            </p>
            {myTurn && why && <p className="mg-why">{why}</p>}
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
            {needGive && (
              <div className="mg-pick" role="group" aria-label="渡すカード">
                <span>渡すカードは？</span>
                {giveOpts.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={"mg-chip mg-chip-card" + (give === c ? " is-selected" : "")}
                    aria-pressed={give === c}
                    onClick={() => setGive(c)}
                  >
                    <CardFace kind={kindOf(state, c)} small />
                  </button>
                ))}
              </div>
            )}
            {askMugio && (
              <div className="mg-pick" role="group" aria-label="むぎおを渡すか">
                <button
                  type="button"
                  className={"mg-chip mg-chip-mugio" + (giveMugio ? " is-selected" : "")}
                  aria-pressed={giveMugio}
                  onClick={() => setGiveMugio(!giveMugio)}
                >
                  <CardFace kind="mugio" small />
                  むぎおを渡す
                </button>
                <span className="mg-pick-note">{giveMugio ? "むぎおを渡します" : "むぎお以外からランダムに渡します"}</span>
              </div>
            )}
            {myTurn && (
              <button className="btn btn-primary mg-go" disabled={!ready} onClick={submit}>
                出す
              </button>
            )}
          </div>
        )}

        <div className="mg-hand" role="group" aria-label="あなたの手札">
          {myHand.map((c) => {
            const dim = myTurn && cannotPlay(state, me, c) !== null;
            const label = dim ? dimLabel(kindOf(state, c)) : null;
            const by = result ? [] : (knowers.get(c) ?? []);
            return (
              <span key={c} data-card={c} className="mg-hand-slot">
                <button
                  type="button"
                  className={"mg-hand-card" + (selected === c ? " selected" : "") + (dim ? " dim" : "")}
                  aria-pressed={selected === c}
                  onClick={() => {
                    setSelected(selected === c ? null : c);
                    setTarget(null);
                    setGive(null);
                    setGiveMugio(false);
                  }}
                >
                  <CardFace kind={kindOf(state, c)} />
                  {isFresh(c) && <span className="mg-fresh">NEW</span>}
                  {label && <span className="mg-dim-label">{label}</span>}
                </button>
                {by.length > 0 && (
                  <span className="mg-knowers" aria-label={`知っている人：${by.map((v) => state.players[v].name).join("・")}`}>
                    {by.map((v) => (
                      <Avatar key={v} player={state.players[v]} />
                    ))}
                  </span>
                )}
              </span>
            );
          })}
          {myHand.length === 0 && <p className="mg-empty">手札はもうありません</p>}
        </div>
        {anyKnown && !result && <p className="mg-knowers-note">カードの下の顔：そのカードを持っていると知っている人</p>}
      </div>

      {anim?.flights && (
        <div className="mg-fly-layer" aria-hidden>
          {anim.flights.map((f) => (
            <span
              key={f.key}
              className="mg-fly"
              style={
                {
                  left: f.x,
                  top: f.y,
                  "--dx": `${f.dx}px`,
                  "--dy": `${f.dy}px`,
                  animationDelay: `${f.delay}ms`,
                  animationDuration: `${f.dur}ms`,
                } as CSSProperties
              }
            >
              {f.kind ? <CardFace kind={f.kind} /> : <span className="mg-card-back mg-fly-back" />}
            </span>
          ))}
        </div>
      )}

      {guide && <Guide state={state} focus={guide.focus} onClose={() => setGuide(null)} />}
    </div>
  );
}

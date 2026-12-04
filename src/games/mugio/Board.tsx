import { useEffect, useMemo, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { sound } from "../../platform/sound";
import { BAG_ART, CARD_ART, CPU_ART, HUMAN_ART } from "./art";
import {
  bagLeft,
  BAG,
  CARD_DEFS,
  canStop,
  HUMAN_NAMES,
  inDanger,
  KINDS,
  MUGIO_BONUS,
  posOfSeat,
  stake,
  tableAt,
  treatPoints,
} from "./engine";
import type { CardKind, MugioAction, MugioEvent, MugioState, Player } from "./types";
import "./style.css";

/** できごとを1つ出してから、次を出すまでの間（ミリ秒）。何が起きたか目で追えるように */
const PAUSE: Record<MugioEvent["t"], number> = {
  turn: 700,
  draw: 800,
  chase: 1300,
  bust: 1700,
  bank: 1400,
  refill: 900,
  end: 0,
};

function Avatar({ player }: { player: Player }) {
  // 動物の名前（既定の名前）ならその動物の絵。自分で入れた名前なら席ごとの絵
  const named = HUMAN_NAMES.indexOf(player.name);
  const src = player.seat === null ? CPU_ART[player.name] : HUMAN_ART[named >= 0 ? named : player.seat];
  return <img className="mg-avatar" src={src} alt="" aria-hidden />;
}

function Card({ kind, small, fresh }: { kind: CardKind; small?: boolean; fresh?: boolean }) {
  const def = CARD_DEFS[kind];
  const tone = kind === "crow" ? "crow" : kind === "mugio" ? "mugio" : "treat";
  return (
    <span className={`mg-card mg-tone-${tone}` + (small ? " mg-card-small" : "") + (fresh ? " is-fresh" : "")}>
      <img className={"mg-card-art" + (kind === "mugio" ? " mg-dance" : "")} src={CARD_ART[kind]} alt="" aria-hidden />
      <span className="mg-card-name">{def.name}</span>
      {def.points > 0 && <span className="mg-card-pts">{def.points}</span>}
    </span>
  );
}

/** 場のカード（めくった順。追い払われたカードは除く）。key は記録の中の位置（新しく出たカードだけ動かすため） */
function fieldCards(log: MugioEvent[], upTo: number): { kind: CardKind; key: number }[] {
  let start = 0;
  for (let i = upTo - 1; i >= 0; i--) {
    if (log[i].t === "turn") {
      start = i;
      break;
    }
  }
  let list: { kind: CardKind; key: number }[] = [];
  const drop = (kind: CardKind) => {
    const i = list.findIndex((c) => c.kind === kind);
    if (i >= 0) list = [...list.slice(0, i), ...list.slice(i + 1)];
  };
  for (let i = start; i < upTo; i++) {
    const e = log[i];
    if (e.t === "draw") list.push({ kind: e.card, key: i });
    if (e.t === "chase") {
      drop("crow");
      drop("mugio");
    }
  }
  return list;
}

/** あそびかた（袋の中身と点数） */
function Guide({ rounds, onClose }: { rounds: number; onClose: () => void }) {
  return (
    <div className="mg-guide" role="dialog" aria-label="あそびかた">
      <div className="mg-guide-body">
        <strong className="mg-guide-title">あそびかた</strong>
        <ul className="mg-guide-rules">
          <li>自分の番には、おやつ袋からカードを1枚ずつめくります。</li>
          <li>好きなときに<strong>「やめて持ち帰る」</strong>と、場のおやつが自分の点数になります。</li>
          <li><strong>カラス</strong>は1羽目はだいじょうぶ。<strong>2羽目</strong>が来たら、場のおやつは床に落ちて番がおわります。</li>
          <li>床に落ちたおやつは、<strong>次に持ち帰った人</strong>がまとめてもらえます。</li>
          <li><strong>むぎお</strong>が出ると、踊ってカラスを1羽追い払います（先に出ていれば、あとから来たカラスを）。使わずに持ち帰ると{MUGIO_BONUS}点。</li>
          <li>番は<strong>点数の多い人から</strong>。点数がいちばん少ない人が、その周の最後の番になります（上の欄はその周の番の順に並びます）。</li>
          <li>全員が{rounds}回ずつ番をしたら終わり。点数がいちばん多い人の勝ちです。</li>
        </ul>
        <strong className="mg-guide-title">袋の中身</strong>
        <ul className="mg-guide-cards">
          {KINDS.map((k) => (
            <li key={k}>
              <Card kind={k} small />
              <span>
                <strong>{CARD_DEFS[k].name}</strong>
                <span className="mg-guide-count">×{BAG[k]}</span>
                <br />
                {CARD_DEFS[k].text}
              </span>
            </li>
          ))}
        </ul>
        <p className="mg-guide-note">袋が空になったら、使い終わったカードを混ぜて袋に戻します。</p>
      </div>
      <div className="mg-guide-foot">
        <button className="btn btn-primary" onClick={onClose}>閉じる</button>
      </div>
    </div>
  );
}

export function Board({ state, myPlayer, onAction, disabled, onBusyChange }: BoardProps<MugioState, MugioAction>) {
  const me = myPlayer === null ? state.table.turn : posOfSeat(state, myPlayer);
  const log = state.log;
  const n = state.players.length;
  const name = (pos: number) => (pos === me ? "あなた" : state.players[pos].name);

  // ---- できごとを1つずつ見せる（CPU や他の人が何をしたか追えるように） ----
  const [shown, setShown] = useState(() => {
    // まだ人が操作していない新しいゲームなら、最初から順に見せる
    const humanActed = log.some((e) => (e.t === "draw" || e.t === "bank") && state.players[e.by].seat !== null);
    return humanActed || state.result ? log.length : 0;
  });
  useEffect(() => {
    if (shown > log.length) {
      // 新しいゲームになった
      setShown(0);
      return;
    }
    if (shown === log.length) return;
    const next = log[shown];
    const prev = shown > 0 ? log[shown - 1] : null;
    // 自分がめくったカードはすぐ出す
    // 周の始め（2周目から）は、番の順が変わったことを読めるように長めに見せる
    const roundStart = prev?.t === "turn" && prev.round > 1 && prev.order[0] === prev.by;
    const wait = next.t === "draw" && next.by === me ? 0 : roundStart ? 1800 : prev ? PAUSE[prev.t] : 300;
    const id = window.setTimeout(() => {
      setShown(shown + 1);
      if (next.t === "draw") sound.move();
      if (next.t === "bust") sound.error();
    }, wait);
    return () => window.clearTimeout(id);
  }, [shown, log, me]);
  const busy = shown < log.length;
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);

  const [guide, setGuide] = useState(false);

  const view = useMemo(() => tableAt(state, shown), [state, shown]);
  const prevView = useMemo(() => tableAt(state, Math.max(0, shown - 1)), [state, shown]);
  const last = shown > 0 ? log[shown - 1] : null;
  const field = useMemo(() => fieldCards(log, shown), [log, shown]);
  const turn = view.turn;
  const myTurn = turn === me && !busy && !state.result && !view.over;
  // 持ち帰った・落としたときは、その前の床のおやつを出す（持ち帰った分が分かるように。落ちたおやつは場で落ちる様子を見せてから床に出す）
  const floor = last?.t === "bank" || last?.t === "bust" ? prevView.floor : view.floor;
  const danger = inDanger(view) && !field.some((c) => c.kind === "mugio");
  const guard = field.filter((c) => c.kind === "mugio").length;
  const lastRound = view.round === state.rounds;
  const done = view.over;

  // 今のできごとのひとこと
  let banner: { text: string; tone: string } | null = null;
  if (last?.t === "turn" && last.round > 1 && prevView.round !== last.round)
    banner = { text: `${last.round}周目！ 点数の多い人から順番（少ない人ほどあと）`, tone: "plain" };
  else if (last?.t === "chase") banner = { text: "むぎおが踊って、カラスを追い払った！", tone: "mugio" };
  else if (last?.t === "bust") banner = { text: `カラスが2羽！ おやつが床に落ちた…`, tone: "bust" };
  else if (last?.t === "bank") banner = { text: `${name(last.by)}が${last.points}点持ち帰った！`, tone: "bank" };
  else if (last?.t === "refill") banner = { text: "袋が空になったので、カードを混ぜて戻した", tone: "plain" };
  else if (last?.t === "draw" && last.card === "crow" && danger) banner = { text: "カラスが来た！ もう1羽来たら落としちゃう", tone: "warn" };
  else if (last?.t === "draw" && last.card === "mugio") banner = { text: "むぎおが来た！ カラスが来ても追い払ってくれる", tone: "mugio" };

  const ranking = [...state.players.keys()].sort((a, b) => view.scores[b] - view.scores[a]);
  const winners = done ? state.result?.winners ?? [] : [];

  return (
    <div className="mg">
      {/* ---- みんなの点数 ---- */}
      <div className="mg-round">
        {done ? "おしまい" : lastRound ? `さいごの周（${view.round}/${state.rounds}）` : `${view.round}周目 / ${state.rounds}`}
        <button className="btn-text mg-guide-open" onClick={() => setGuide(true)}>あそびかた</button>
      </div>
      <ol className="mg-seats" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {/* その周の番の順に並べる（点数の多い人から。いちばん少ない人が最後） */}
        {(view.order.length ? view.order : [...state.players.keys()]).map((i) => [state.players[i], i] as const).map(([p, i]) => (
          <li
            key={i}
            className={
              "mg-seat" +
              (i === turn && !done ? " is-turn" : "") +
              (i === me ? " is-me" : "") +
              (winners.includes(i) ? " is-win" : "")
            }
          >
            <Avatar player={p} />
            <span className="mg-seat-name">{i === me ? "あなた" : p.name}</span>
            <span className="mg-seat-score">
              {view.scores[i]}
              <small>点</small>
            </span>
            {last?.t === "bank" && last.by === i && last.points > 0 && (
              <span className="mg-seat-plus" key={shown}>+{last.points}</span>
            )}
            {winners.includes(i) && <img className="mg-seat-dance mg-dance" src={CARD_ART.mugio} alt="" aria-hidden />}
          </li>
        ))}
      </ol>

      {/* ---- テーブル ---- */}
      <section className={"mg-table" + (danger ? " is-danger" : "") + (last?.t === "bust" ? " is-bust" : "")}>
        <div className="mg-bag">
          <img className="mg-bag-art" src={BAG_ART} alt="" aria-hidden />
          <div className="mg-bag-info">
            <span>
              袋 <strong>{bagLeft(view)}</strong>枚
            </span>
            <span className="mg-bag-crow">
              <img src={CARD_ART.crow} alt="" aria-hidden />
              あと<strong>{view.left.crow}</strong>羽
            </span>
            <span className="mg-bag-mugio">
              <img src={CARD_ART.mugio} alt="" aria-hidden />
              あと<strong>{view.left.mugio}</strong>
            </span>
          </div>
        </div>

        {floor.length > 0 && (
          <div className={"mg-floor" + (last?.t === "bank" ? " is-taken" : "")}>
            <span className="mg-floor-label">
              床のおやつ <strong>{treatPoints(floor)}点</strong>
              <small>（持ち帰った人がもらえる）</small>
            </span>
            <span className="mg-floor-cards">
              {floor.map((k, i) => (
                <Card key={i} kind={k} small />
              ))}
            </span>
          </div>
        )}

        <div className="mg-who">
          {done ? (
            <span>結果</span>
          ) : (
            <>
              <Avatar player={state.players[turn]} />
              <span>{turn === me ? "あなたの番" : `${state.players[turn].name}の番`}</span>
              {view.drawn > 0 && !(last?.t === "bust" || last?.t === "bank") && (
                <span className="mg-stake">
                  持ち帰ると <strong>{stake(view)}点</strong>
                </span>
              )}
            </>
          )}
        </div>

        <div className={"mg-field" + (last?.t === "bust" ? " is-fallen" : "") + (last?.t === "bank" ? " is-home" : "")}>
          {done ? (
            <ol className="mg-ranking">
              {ranking.map((i, r) => (
                <li key={i} className={winners.includes(i) ? "is-win" : ""}>
                  <span className="mg-rank">{r + 1}</span>
                  <Avatar player={state.players[i]} />
                  <span className="mg-rank-name">{name(i)}</span>
                  <strong>{view.scores[i]}点</strong>
                </li>
              ))}
            </ol>
          ) : field.length === 0 ? (
            <span className="mg-field-empty">{last?.t === "turn" || !last ? "まだめくっていません" : ""}</span>
          ) : (
            field.map((c) => <Card key={c.key} kind={c.kind} fresh={c.key === shown - 1} />)
          )}
        </div>

        {banner && !done && (
          <p className={`mg-banner mg-banner-${banner.tone}`} key={shown}>
            {banner.tone === "mugio" && <img className="mg-dance" src={CARD_ART.mugio} alt="" aria-hidden />}
            {banner.text}
          </p>
        )}
        {done && state.result && <p className="mg-banner mg-banner-bank">{state.result.text}</p>}
      </section>

      {/* ---- 自分の操作 ---- */}
      <section className="mg-me">
        {myTurn && !disabled ? (
          <>
            <p className="mg-hint">
              {view.drawn === 0
                ? lastRound
                  ? "あなたのさいごの番！ まずは1枚めくろう"
                  : "あなたの番！ まずは1枚めくろう"
                : danger
                  ? `あぶない！ 次にカラスが来たら${stake(view)}点が床に落ちる`
                  : guard > 0
                    ? "むぎおが見張っているから、カラスが来ても1回はだいじょうぶ"
                    : "カラスが1羽来るまではだいじょうぶ"}
            </p>
            <div className="mg-actions">
              <button className="btn mg-btn-draw" onClick={() => onAction({ type: "draw" })}>
                めくる
              </button>
              <button className="btn mg-btn-stop" disabled={!canStop(view)} onClick={() => onAction({ type: "stop" })}>
                やめて持ち帰る
                <small>{canStop(view) ? `+${stake(view)}点` : "1枚めくってから"}</small>
              </button>
            </div>
          </>
        ) : (
          <div className="mg-wait">
            <span>
              {done
                ? winners.includes(me)
                  ? "むぎおもいっしょに踊っています！"
                  : "また遊ぼう！"
                : turn === me
                  ? ""
                  : `${state.players[turn].name}の番…`}
            </span>
            {busy && (
              <button className="btn btn-quiet btn-small" onClick={() => setShown(log.length)}>
                はやく ›
              </button>
            )}
          </div>
        )}
      </section>

      {guide && <Guide rounds={state.rounds} onClose={() => setGuide(false)} />}
    </div>
  );
}

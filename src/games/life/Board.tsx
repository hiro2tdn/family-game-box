import { useEffect, useMemo, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { sound } from "../../platform/sound";
import { CPU_ART, HUMAN_ART, MUGIO_ART } from "./art";
import { GOAL, GOAL_BONUS, HUMAN_NAMES, JOBS, posOfSeat, SQUARES, START_MONEY, tableAt } from "./engine";
import type { LifeAction, LifeEvent, LifeState, Player, Square } from "./types";
import "./style.css";

/** できごとを1つ出してから、次を出すまでの間（ミリ秒）。何が起きたか目で追えるように */
const PAUSE: Record<LifeEvent["t"], number> = {
  turn: 500,
  roll: 800,
  step: 260,
  payday: 1000,
  land: 1700,
  goal: 1600,
  end: 0,
};

/** 盤の列の数（へびのように折り返す） */
const COLS = 6;

function Avatar({ player, className = "lf-avatar" }: { player: Player; className?: string }) {
  // 動物の名前（既定の名前）ならその動物の絵。自分で入れた名前なら席ごとの絵
  const named = HUMAN_NAMES.indexOf(player.name);
  const src = player.seat === null ? CPU_ART[player.name] : HUMAN_ART[named >= 0 ? named : player.seat];
  return <img className={className} src={src} alt="" aria-hidden />;
}

const yen = (n: number) => `${n}万円`;
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** マスの下の段に書く、起きることの短い説明 */
function effectLabel(sq: Square): string {
  switch (sq.kind) {
    case "money":
      return signed(sq.amount);
    case "payday":
      return "きゅうりょう";
    case "gift":
      return `お祝い`;
    case "promote":
      return `給料${signed(sq.amount)}`;
    case "jump":
      return `${signed(sq.amount)}マス`;
    default:
      return "";
  }
}

function tone(sq: Square): string {
  if (sq.kind === "money") return sq.amount > 0 ? "plus" : "minus";
  return sq.kind;
}

/** サイコロ（目は点で出す） */
function Die({ n, rolling }: { n: number | null; rolling: boolean }) {
  const pips: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  return (
    <span className={"lf-die" + (rolling ? " is-rolling" : "")} aria-label={n ? `サイコロの目 ${n}` : "サイコロ"}>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={"lf-pip" + (n && pips[n].includes(i) ? " is-on" : "")} />
      ))}
    </span>
  );
}

/** あそびかた */
function Guide({ onClose }: { onClose: () => void }) {
  return (
    <div className="lf-guide" role="dialog" aria-label="あそびかた">
      <div className="lf-guide-body">
        <strong className="lf-guide-title">あそびかた</strong>
        <ul className="lf-guide-rules">
          <li>始めにくじで<strong>しごと</strong>が決まります。しごとで給料がちがいます。お金は{START_MONEY}万円からスタート。</li>
          <li>自分の番には<strong>「サイコロをふる」</strong>を押すだけ。出た目だけ進み、止まったマスのことが起きます。</li>
          <li><strong>給料日</strong>のマスは、通りすぎるだけでも給料がもらえます。</li>
          <li><strong>お祝い</strong>のマスに止まると、ほかのみんなからお祝いのお金をもらえます。</li>
          <li>ちかみち・わすれもので進んだりもどったりした先のマスでは、何も起きません。</li>
          <li>ゴールした順に{GOAL_BONUS.map((b) => yen(b)).join("・")}のボーナス。ぴったりでなくてもゴールできます。</li>
          <li>全員ゴールしたら終わり。<strong>お金がいちばん多い人</strong>の勝ちです。</li>
        </ul>
        <strong className="lf-guide-title">しごとと給料</strong>
        <ul className="lf-guide-jobs">
          {JOBS.map((j) => (
            <li key={j.name}>
              {j.name} <strong>{yen(j.salary)}</strong>
            </li>
          ))}
        </ul>
      </div>
      <div className="lf-guide-foot">
        <button className="btn btn-primary" onClick={onClose}>閉じる</button>
      </div>
    </div>
  );
}

export function Board({ state, myPlayer, onAction, disabled, onBusyChange }: BoardProps<LifeState, LifeAction>) {
  const me = myPlayer === null ? state.table.turn : posOfSeat(state, myPlayer);
  const log = state.log;
  const n = state.players.length;
  const name = (pos: number) => (pos === me ? "あなた" : state.players[pos].name);

  // ---- できごとを1つずつ見せる（CPU や他の人が何をしたか追えるように） ----
  const [shown, setShown] = useState(() => {
    // まだ人がふっていない新しいゲームなら、最初から順に見せる
    const humanActed = log.some((e) => e.t === "roll" && state.players[e.by].seat !== null);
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
    // 自分がふったサイコロはすぐ出す
    const wait = next.t === "roll" && next.by === me ? 0 : prev ? PAUSE[prev.t] : 300;
    const id = window.setTimeout(() => {
      setShown(shown + 1);
      if (next.t === "step") sound.move();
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
  const turn = view.turn;
  const done = view.over;
  const myTurn = turn === me && !busy && !state.result && !done;
  const winners = done ? state.result?.winners ?? [] : [];

  // この番のサイコロの目（番が変わるまで出しておく）
  let die: number | null = null;
  for (let i = shown - 1; i >= 0; i--) {
    const e = log[i];
    if (e.t === "turn") break;
    if (e.t === "roll") {
      die = e.n;
      break;
    }
  }

  // 今のできごとのひとこと
  let banner: { text: string; tone: string } | null = null;
  if (last?.t === "roll") banner = { text: `${name(last.by)}のサイコロは ${last.n}！`, tone: "plain" };
  else if (last?.t === "payday") banner = { text: `給料日！ ${name(last.by)}は${yen(view.salary[last.by])}もらった`, tone: "plus" };
  else if (last?.t === "goal")
    banner = { text: `${name(last.by)}が${last.rank + 1}ばんにゴール！ ボーナス${yen(GOAL_BONUS[last.rank] ?? 0)}`, tone: "goal" };
  else if (last?.t === "land") {
    const sq = SQUARES[last.sq];
    const extra =
      sq.kind === "money"
        ? `（${signed(sq.amount)}万円）`
        : sq.kind === "gift"
          ? `（1人${yen(sq.amount)}ずつ、あわせて${yen(sq.amount * (n - 1))}）`
          : "";
    banner = { text: sq.text + extra, tone: tone(sq) };
  }

  // お金がふえた・へった人に、ふえた分を出す
  const deltas = view.money.map((m, i) => m - prevView.money[i]);

  // 盤：へびのように折り返して並べる
  const cellPos = (i: number) => {
    const row = Math.floor(i / COLS);
    const col = row % 2 === 0 ? i % COLS : COLS - 1 - (i % COLS);
    return { gridRow: row + 1, gridColumn: col + 1 };
  };
  const moving = last && (last.t === "step" || last.t === "land") ? last.by : -1;

  const ranking = [...state.players.keys()].sort((a, b) => view.money[b] - view.money[a]);

  return (
    <div className="lf">
      {/* ---- みんなのお金 ---- */}
      <div className="lf-top">
        <span>{done ? "おしまい" : `ゴールした人 ${view.finished.length}/${n}`}</span>
        <button className="btn-text lf-guide-open" onClick={() => setGuide(true)}>あそびかた</button>
      </div>
      <ol className="lf-seats" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {state.players.map((p, i) => (
          <li
            key={i}
            className={
              "lf-seat" +
              (i === turn && !done ? " is-turn" : "") +
              (i === me ? " is-me" : "") +
              (winners.includes(i) ? " is-win" : "")
            }
          >
            <Avatar player={p} />
            <span className="lf-seat-name">{i === me ? "あなた" : p.name}</span>
            <span className="lf-seat-job">{JOBS[p.job].name}</span>
            <span className="lf-seat-job">給料{view.salary[i]}万円</span>
            <span className="lf-seat-money">
              {view.money[i]}
              <small>万円</small>
            </span>
            {deltas[i] !== 0 && (
              <span className={"lf-seat-delta" + (deltas[i] < 0 ? " is-minus" : "")} key={shown}>
                {signed(deltas[i])}
              </span>
            )}
            {view.finished.includes(i) && !done && <span className="lf-seat-goal">ゴール</span>}
            {winners.includes(i) && <img className="lf-seat-dance lf-dance" src={MUGIO_ART} alt="" aria-hidden />}
          </li>
        ))}
      </ol>

      {/* ---- すごろくの盤 ---- */}
      <ol className="lf-board" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
        {SQUARES.map((sq, i) => {
          const here = state.players.map((_, p) => p).filter((p) => view.pos[p] === i);
          const landed = last?.t === "land" && last.sq === i;
          return (
            <li key={i} className={`lf-sq lf-sq-${tone(sq)}` + (landed ? " is-landed" : "")} style={cellPos(i)}>
              <span className="lf-sq-label">{sq.label}</span>
              <span className="lf-sq-effect">{effectLabel(sq)}</span>
              {here.length > 0 && (
                <span className={"lf-pawns" + (here.length > 1 ? " is-many" : "")}>
                  {here.map((p) => (
                    <span key={p} className={"lf-pawn" + (p === moving ? " is-moving" : "") + (p === me ? " is-me" : "")}>
                      <Avatar player={state.players[p]} className="lf-pawn-art" />
                    </span>
                  ))}
                </span>
              )}
              {i === GOAL && done && <img className="lf-goal-dance lf-dance" src={MUGIO_ART} alt="" aria-hidden />}
            </li>
          );
        })}
      </ol>

      {/* ---- ひとことと、サイコロ ---- */}
      <section className="lf-me">
        {done ? (
          <>
            <ol className="lf-ranking">
              {ranking.map((i, r) => (
                <li key={i} className={winners.includes(i) ? "is-win" : ""}>
                  <span className="lf-rank">{r + 1}</span>
                  <Avatar player={state.players[i]} />
                  <span className="lf-rank-name">{name(i)}</span>
                  <strong>{yen(view.money[i])}</strong>
                </li>
              ))}
            </ol>
            {state.result && <p className="lf-banner lf-banner-goal">{state.result.text}</p>}
          </>
        ) : (
          <>
            <div className="lf-who">
              <Avatar player={state.players[turn]} />
              <span>{turn === me ? "あなたの番" : `${state.players[turn].name}の番`}</span>
              <Die n={die} rolling={last?.t === "roll"} />
            </div>
            {banner ? (
              <p className={`lf-banner lf-banner-${banner.tone}`} key={shown}>
                {banner.text}
              </p>
            ) : (
              <p className="lf-banner lf-banner-quiet">{myTurn ? "サイコロをふって進もう！" : " "}</p>
            )}
            {myTurn && !disabled ? (
              <button className="btn lf-btn-roll" onClick={() => onAction({ type: "roll" })}>
                サイコロをふる
              </button>
            ) : (
              <div className="lf-wait">
                <span>{turn === me ? "" : `${state.players[turn].name}の番…`}</span>
                {busy && (
                  <button className="btn btn-quiet btn-small" onClick={() => setShown(log.length)}>
                    はやく ›
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {guide && <Guide onClose={() => setGuide(false)} />}
    </div>
  );
}

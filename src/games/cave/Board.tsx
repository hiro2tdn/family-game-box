import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CaveCard } from "./art";
import { EXPEDITIONS, isOver, pathOf, TRAP_NAMES, trapOf, type CaveAction, type CaveState } from "./rules";
import "./style.css";

/** 探検が終わったとき、その道を見せる時間（ms） */
const END_MS = 2800;
/** 道のカードを見せる枠の数（多いときは新しいほうから） */
const SLOTS = 16;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels, held = [] }: BoardProps<CaveState, CaveAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const ended = s.last?.end ? s.last : null;
  // 探検が終わった直後は、終わった道をしばらく見せる（この画面の時計）
  const [showEnd, setShowEnd] = useState<number | null>(null);
  const endKey = ended ? ended.expedition : -1;
  useEffect(() => {
    if (endKey < 0) return;
    setShowEnd(endKey);
    const id = window.setTimeout(() => setShowEnd(null), END_MS);
    return () => window.clearTimeout(id);
  }, [endKey]);
  const showingEnd = ended !== null && (showEnd === ended.expedition || over);

  const path = showingEnd && ended?.path ? ended.path : pathOf(s);
  const shown = path.slice(Math.max(0, path.length - SLOTS));
  const newest = path[path.length - 1];
  const twice = (c: number) => c < 0 && path.indexOf(c) !== path.lastIndexOf(c);

  const inside = me !== null && s.inCave[me] && !over;
  const mine = me !== null ? s.picks[me] : null;
  const canPick = inside && mine === null && !showingEnd;
  // 選んだ席（ほかの人は、サーバーが預かっている席。進むか戻るかは、みんなが選ぶまで見えない）
  const picked = (i: number) => s.picks[i] !== null || held.includes(i);
  const names = (ps: number[]) => ps.map((p) => playerLabels[p]).join("・");

  let line = "奥へ進む？ 戻る？";
  let sub = "";
  if (over) line = "おしまい！";
  if (showingEnd && ended) {
    line = ended.end === "trap" ? `${TRAP_NAMES[ended.trap]}が2回！` : ended.end === "all" ? "みんな戻った" : "洞くつの一番奥まで来た";
    sub = ended.end === "trap" ? "中にいた人は宝石をなくした" : `${ended.expedition + 1}回目の探検はおしまい`;
  } else if (!over && s.last && s.last.expedition === s.expedition && s.last.back.length) {
    sub = `${names(s.last.back)}が戻った${s.last.share ? `（道の宝石を${s.last.share}個ずつ）` : ""}`;
  }
  if (!over && !showingEnd && newest !== undefined && newest < 0) line = `わな：${TRAP_NAMES[trapOf(newest)]}！`;
  else if (!over && !showingEnd && newest !== undefined) line = `宝石${newest}個！`;

  return (
    <GameFrame
      className="cave"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : s.inCave.flatMap((c, i) => (c && !picked(i) ? [i] : []))}
      scores={s.bank}
      unit="個"
      notes={s.inCave.map((c, i) => (over ? undefined : c ? picked(i) ? `${s.carried[i]}個・選んだ` : `探検中・${s.carried[i]}個` : "戻った"))}
      hint={showingEnd && !over ? "次の探検の用意をしています" : canPick ? "進むか戻るか選んでね" : inside && mine !== null ? "みんなを待っています" : over ? "" : "戻った人は見る番です"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        探検 {Math.min((showingEnd && ended ? ended.expedition : s.expedition) + 1, EXPEDITIONS)} / {EXPEDITIONS}
      </p>
      <div className={"cv-line" + (showingEnd && ended?.end === "trap" ? " is-bad" : "")} aria-live="polite">
        <span className="cv-main">{line}</span>
        <span className="cv-sub">{sub || " "}</span>
      </div>
      <div className="cv-path" aria-label="洞くつの道">
        {Array.from({ length: SLOTS }, (_, k) => (
          <CaveCard key={k} card={shown[k]} hot={shown[k] !== undefined && (k === shown.length - 1 || twice(shown[k]))} />
        ))}
      </div>
      <p className="cv-floor">
        道に残った宝石 <strong>{showingEnd ? "—" : s.floor}</strong> 個
      </p>
      <div className="cv-btns">
        <button type="button" className={"kit-btn is-big" + (mine === "back" ? " is-picked" : "")} disabled={!canPick} onClick={() => onAction({ type: "choose", go: false, expedition: s.expedition, step: s.at })}>
          戻る
        </button>
        <button type="button" className={"kit-btn is-primary is-big" + (mine === "go" ? " is-picked" : "")} disabled={!canPick} onClick={() => onAction({ type: "choose", go: true, expedition: s.expedition, step: s.at })}>
          進む
        </button>
      </div>
    </GameFrame>
  );
}

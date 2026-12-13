import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { BAR, CHECKERS, legalMoves, OFF, pipsOf, targetOf, type BgAction, type BgState } from "./rules";
import "./style.css";

const INK = "#26324f";
/** 盤の絵の大きさ：列は 点6・バー・点6・ゴール の14列 */
const CW = 24;
const W = CW * 14;
const HALF = 5 * CW;
const GAP = 18;
const H = HALF * 2 + GAP;

/** 席0から見た並びの「場所」(0〜23) → 列と上下。0〜5 は右下、6〜11 は左下、12〜17 は左上、18〜23 は右上 */
function slotXY(slot: number): { col: number; top: boolean } {
  if (slot < 12) return { col: slot < 6 ? 12 - slot : 11 - slot, top: false };
  return { col: slot < 18 ? slot - 12 : slot - 11, top: true };
}

export function Board(props: BoardProps<BgState, BgAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.over ? -1 : s.turn);
  const me = props.myPlayer === 1 ? 1 : 0;
  const them = 1 - me;
  // 席1の人には盤を回して見せる（自分の陣地がいつも右下）
  const pointAt = (slot: number) => (me === 0 ? slot : 23 - slot);
  const legal = myTurn ? legalMoves(s) : [];
  const [sel, setSel] = useState<{ from: number; key: number } | null>(null);
  const from = sel && sel.key === s.moves ? sel.from : null;
  const dests = new Map<number, number>();
  if (from !== null)
    for (const m of legal.filter((m) => m.from === from)) {
      const to = targetOf(s, me, from, m.die)!;
      // ゴールへ出すときは、小さいほうの目を使う
      if (!dests.has(to) || m.die < dests.get(to)!) dests.set(to, m.die);
    }
  const canFrom = (p: number) => legal.some((m) => m.from === p);
  const tapPoint = (p: number) => {
    if (from !== null && dests.has(p)) {
      props.onAction({ type: "move", from, die: dests.get(p)! });
      setSel(null);
    } else if (canFrom(p) && from !== p) setSel({ from: p, key: s.moves });
    else setSel(null);
  };

  const used = [...s.rolled];
  for (const d of s.dice) used.splice(used.indexOf(d), 1);
  const last = s.last;
  const msg = s.skipped
    ? `${props.playerLabels[s.skipped.seat]}は動かせないので番を飛ばした（${s.skipped.rolled.slice(0, 2).join("・")}）`
    : last
      ? `${props.playerLabels[last.seat]}が動かしました${last.hit ? "。コマをバーへ送った！" : last.to === OFF ? "。ゴールへ出した" : ""}`
      : "サイコロの目だけコマを進める。自分の陣地は右下";

  const checkers = (n: number, seat: number, x: number, top: boolean, hot: boolean) => {
    const shown = Math.min(n, 5);
    return Array.from({ length: shown }, (_, k) => {
      const cy = top ? CW / 2 + k * CW : H - CW / 2 - k * CW;
      return (
        <g key={k} className={`seat-c${seat}`}>
          <circle cx={x} cy={cy} r={CW / 2 - 1.2} className={"bg-chk" + (hot && k === shown - 1 ? " is-sel" : "")} />
          {k === shown - 1 && n > 5 && (
            <text x={x} y={cy + 4} textAnchor="middle" className="bg-more">
              {n}
            </text>
          )}
        </g>
      );
    });
  };

  return (
    <GameFrame
      className="backgammon"
      {...frame}
      scores={[s.off[0], s.off[1]]}
      unit="ゴール"
      notes={[0, 1].map((p) => `残り${pipsOf(s, p)}`)}
      hint={from !== null ? "進める先をタップ" : myTurn ? "動かすコマをタップ" : ""}
    >
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      <svg className="bg-board" viewBox={`0 0 ${W} ${H}`} aria-label="バックギャモンの盤">
        <rect width={W} height={H} rx="8" fill="#8a5a33" />
        <rect x="2" y="2" width={CW * 13 - 4} height={H - 4} rx="6" fill="#e9d3a8" />
        <rect x={CW * 6} y="0" width={CW} height={H} fill="#8a5a33" />
        {/* 点（三角） */}
        {Array.from({ length: 24 }, (_, slot) => {
          const p = pointAt(slot);
          const { col, top } = slotXY(slot);
          const x0 = col * CW;
          const cx = x0 + CW / 2;
          const v = s.points[p];
          const seat = v > 0 ? 0 : 1;
          const tri = top ? `M${x0 + 1} 2 L${x0 + CW - 1} 2 L${cx} ${HALF - 4} Z` : `M${x0 + 1} ${H - 2} L${x0 + CW - 1} ${H - 2} L${cx} ${H - HALF + 4} Z`;
          const can = canFrom(p) || dests.has(p);
          return (
            <g
              key={slot}
              role="button"
              aria-label={`点 ${v === 0 ? "空" : `${Math.abs(v)}個`}`}
              className={"bg-point" + (can ? " can" : "")}
              onClick={() => can && tapPoint(p)}
            >
              <rect x={x0} y={top ? 0 : H - HALF} width={CW} height={HALF} fill="transparent" />
              <path d={tri} fill={col % 2 === (top ? 0 : 1) ? "#b5503c" : "#f6efe0"} stroke="#8a5a33" strokeWidth="1" />
              {dests.has(p) && <circle cx={cx} cy={top ? HALF - 10 : H - HALF + 10} r="5" fill="#f1c40f" stroke={INK} strokeWidth="1.5" />}
              {v !== 0 && checkers(Math.abs(v), seat, cx, top, from === p)}
            </g>
          );
        })}
        {/* バー（上が相手、下が自分） */}
        <g role="button" aria-label={`バー ${s.bar[me]}個`} className={"bg-point" + (canFrom(BAR) ? " can" : "")} onClick={() => canFrom(BAR) && tapPoint(BAR)}>
          <rect x={CW * 6} y={H / 2} width={CW} height={H / 2} fill="transparent" />
          {s.bar[me] > 0 && checkers(s.bar[me], me, CW * 6.5, false, from === BAR)}
        </g>
        {s.bar[them] > 0 && checkers(s.bar[them], them, CW * 6.5, true, false)}
        {/* ゴール（右はし。下が自分） */}
        <g role="button" aria-label={`ゴール ${s.off[me]}個`} className={"bg-point" + (dests.has(OFF) ? " can" : "")} onClick={() => dests.has(OFF) && tapPoint(OFF)}>
          <rect x={CW * 13} y={H / 2 + 2} width={CW - 2} height={H / 2 - 4} rx="4" fill={dests.has(OFF) ? "#f8e27a" : "#6e4627"} />
          <text x={CW * 13.5} y={H - 10} textAnchor="middle" className="bg-off">
            {s.off[me]}
          </text>
        </g>
        <rect x={CW * 13} y="2" width={CW - 2} height={H / 2 - 4} rx="4" fill="#6e4627" />
        <text x={CW * 13.5} y="18" textAnchor="middle" className="bg-off">
          {s.off[them]}
        </text>
        {[me, them].map((seat) => (
          <g key={seat} className={`seat-c${seat}`}>
            <rect x={CW * 13 + 3} y={seat === me ? H / 2 + 6 : 24} width={CW - 8} height={((H / 2 - 40) * s.off[seat]) / CHECKERS} rx="2" fill="var(--seat)" />
          </g>
        ))}
      </svg>
      <div className="bg-dice" aria-label="サイコロ">
        {[0, 1, 2, 3].map((k) => {
          const v = s.rolled[k];
          // 使った目は、同じ目の前のほうから薄くする
          const isUsed = v !== undefined && s.rolled.slice(0, k + 1).filter((x) => x === v).length <= used.filter((x) => x === v).length;
          return (
            <span key={k} className={"bg-die" + (v === undefined || s.over ? " is-hidden" : "") + (isUsed ? " is-used" : "")}>
              <Die value={v ?? 1} size={40} />
            </span>
          );
        })}
      </div>
    </GameFrame>
  );
}

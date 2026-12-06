import { useMemo, useRef, useState } from "react";
import { cardOf } from "../../platform/kit/cards";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { PlayingCard } from "../../platform/ui/PlayingCard";
import { COUNT, dealOf, isFree, rankOf, ROWS, TIME } from "./rules";

type Sel = { from: "p"; i: number } | { from: "w" };

export function Play({ seed, onDone }: ChallengePlayProps) {
  const deal = useMemo(() => dealOf(seed), [seed]);
  const [removed, setRemoved] = useState<boolean[]>(() => Array(COUNT).fill(false));
  const [stockPos, setStockPos] = useState(0);
  /** めくった山（上が最後）。消したカードはのぞく */
  const [waste, setWaste] = useState<number[]>([]);
  const [sel, setSel] = useState<Sel | null>(null);
  const [count, setCount] = useState(0);
  const sent = useRef(false);
  const finish = (v: number) => {
    if (!sent.current) {
      sent.current = true;
      onDone(v);
    }
  };
  const left = useTimeLimit(TIME, () => finish(count));
  const wasteTop = waste[waste.length - 1];
  const idOf = (s: Sel) => (s.from === "p" ? deal.pyramid[s.i] : wasteTop);
  const apply = (picks: Sel[]) => {
    const r = [...removed];
    let w = [...waste];
    for (const p of picks) {
      if (p.from === "p") r[p.i] = true;
      else w = w.slice(0, -1);
    }
    const c = count + picks.length;
    setRemoved(r);
    setWaste(w);
    setCount(c);
    setSel(null);
    if (r.every(Boolean)) finish(c + Math.floor(left / 5));
  };
  const choose = (s: Sel) => {
    if (left <= 0) return;
    if (rankOf(idOf(s)) === 13) return apply([s]);
    if (!sel) return setSel(s);
    const same = sel.from === s.from && (s.from === "w" || (sel.from === "p" && sel.i === (s as { i: number }).i));
    if (same) return setSel(null);
    if (rankOf(idOf(sel)) + rankOf(idOf(s)) === 13) apply([sel, s]);
    else setSel(s);
  };
  const flip = () => {
    if (stockPos >= deal.stock.length) {
      // 山札がなくなったら、めくった山を裏がえしてもどす（1回めくりなおせる）
      setStockPos(0);
      setWaste([]);
    } else {
      setWaste([...waste, deal.stock[stockPos]]);
      setStockPos(stockPos + 1);
    }
    setSel(null);
  };
  const W = `calc(min(100cqw, 54cqh) / ${ROWS + 0.4})`;
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">消した数 {count}</p>
      <div className="pyr" style={{ display: "grid", gap: 2, justifyItems: "center", ["--w" as string]: W }}>
        {Array.from({ length: ROWS }, (_, r) => (
          <div key={r} style={{ display: "flex", gap: 2, marginTop: r ? "calc(var(--w) * -0.55)" : 0 }}>
            {Array.from({ length: r + 1 }, (_, c) => {
              const i = (r * (r + 1)) / 2 + c;
              if (removed[i]) return <span key={c} style={{ width: "var(--w)", aspectRatio: "5 / 7" }} />;
              const free = isFree(removed, i);
              return (
                <span key={c} style={{ width: "var(--w)", opacity: free ? 1 : 0.75, position: "relative", zIndex: r }}>
                  <PlayingCard card={cardOf(deal.pyramid[i])} small can={free} picked={sel?.from === "p" && sel.i === i} onClick={free ? () => choose({ from: "p", i }) : undefined} />
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className="kit-row" style={{ gap: 10 }}>
        <button type="button" className="kit-btn" style={{ minWidth: 200 }} onClick={flip}>
          {stockPos >= deal.stock.length ? "山札を戻す" : `山札をめくる（${deal.stock.length - stockPos}）`}
        </button>
        {wasteTop !== undefined ? <PlayingCard card={cardOf(wasteTop)} small can picked={sel?.from === "w"} onClick={() => choose({ from: "w" })} /> : <PlayingCard card={null} small label="めくった札" />}
      </div>
    </>
  );
}

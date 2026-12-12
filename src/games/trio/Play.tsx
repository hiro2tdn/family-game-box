import { useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { boardOf, COLORS, isTrio, SHAPES, TIME, type Card } from "./rules";
import "./style.css";

/** カードの絵：形を数だけ縦に並べる */
function CardArt({ card }: { card: Card }) {
  const fill = COLORS[card.color].css;
  const n = card.count + 1;
  const ys = n === 1 ? [50] : n === 2 ? [34, 66] : [20, 50, 80];
  return (
    <svg viewBox="0 0 60 100" width="100%" height="100%" aria-hidden>
      {ys.map((y, k) =>
        card.shape === 0 ? (
          <circle key={k} cx="30" cy={y} r="11" fill={fill} />
        ) : card.shape === 1 ? (
          <path key={k} d={`M30 ${y - 12} L43 ${y + 10} L17 ${y + 10} Z`} fill={fill} strokeLinejoin="round" />
        ) : (
          <rect key={k} x="19" y={y - 11} width="22" height="22" rx="2" fill={fill} />
        ),
      )}
    </svg>
  );
}

export function Play({ seed, onDone }: ChallengePlayProps) {
  const [k, setK] = useState(0);
  const cards = useMemo(() => boardOf(seed, k), [seed, k]);
  const [sel, setSel] = useState<number[]>([]);
  const [msg, setMsg] = useState("");
  const score = useRef(0);
  const left = useTimeLimit(TIME, () => onDone(score.current));
  const tap = (i: number) => {
    if (sel.includes(i)) return setSel(sel.filter((x) => x !== i));
    const next = [...sel, i];
    if (next.length < 3) return setSel(next);
    const ok = isTrio(cards[next[0]], cards[next[1]], cards[next[2]]);
    score.current += ok ? 1 : -1;
    setMsg(ok ? "そろった！" : "ざんねん");
    setSel([]);
    if (ok) setK(k + 1);
  };
  return (
    <>
      <TimeBar left={left} total={TIME} />
      {/* 点はまん中。ひとこと（そろった！など）は右に出す */}
      <p className="kit-sub tr-score">
        <span />
        <span>{score.current} 点</span>
        <span className="tr-msg">{msg}</span>
      </p>
      <div className="tr-board">
        {cards.map((c, i) => (
          <button
            key={`${k}-${i}`}
            type="button"
            className={"tr-card" + (sel.includes(i) ? " is-selected" : "")}
            disabled={left <= 0}
            aria-label={`${COLORS[c.color].name}の${SHAPES[c.shape]} ${c.count + 1}個`}
            onClick={() => tap(i)}
          >
            <CardArt card={c} />
          </button>
        ))}
      </div>
      <p className="kit-sub">形・色・数が、どれも「全部同じ」か「全部違う」</p>
    </>
  );
}

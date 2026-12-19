import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { isOver, SAND, type BouAction, type BouState } from "./rules";
import "./style.css";

const LEAN_DEG = [0, 6, 14, 24];
const LEAN_TEXT = ["まっすぐ立っている", "少し傾いてきた", "かなり傾いている…", "今にも倒れそう！"];

/** 砂山と棒の絵（砂が減るほど山が低くなり、棒は傾く） */
function Hill({ sand, lean, fell }: { sand: number; lean: number; fell: boolean }) {
  const h = 20 + (sand / SAND) * 70;
  const deg = fell ? 80 : LEAN_DEG[lean];
  return (
    <svg className="bo-hill" viewBox="0 0 240 170" role="img" aria-label={fell ? "棒が倒れた" : `砂 ${sand}、${LEAN_TEXT[lean]}`}>
      <line x1={0} y1={160} x2={240} y2={160} stroke="#26324f" strokeWidth={2} />
      <path d={`M 20 160 Q 120 ${160 - h * 2} 220 160 Z`} fill="#e8cf96" stroke="#26324f" strokeWidth={2} strokeLinejoin="round" />
      <g transform={`rotate(${deg} 120 ${160 - h})`}>
        <rect x={116} y={160 - h - 70} width={8} height={78} rx={3} fill="#b07a45" stroke="#26324f" strokeWidth={2} />
      </g>
    </svg>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<BouState, BouAction>) {
  const over = isOver(s);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : s.turn);
  const last = s.last;
  // 倒れた直後は、倒れた絵を見せる（次の山はもう始まっている）
  const justFell = !!last?.fell && s.got.every((g) => g === 0);
  const message = !last
    ? "倒さないように砂を取ろう"
    : last.fell
      ? `${playerLabels[last.seat]}が倒した！ その山の砂はなしに`
      : `${playerLabels[last.seat]}が${last.take}すくい取った`;
  return (
    <GameFrame
      className="bou"
      {...frame}
      scores={s.totals}
      unit="点"
      notes={s.got.map((g) => (!over && g > 0 ? `この山 ${g}` : undefined))}
      hint="何すくい取る？"
    >
      <p className="kit-sub">{over ? "終わり" : `${s.hill + 1} / ${s.players} 山目`}</p>
      <p className="kit-msg" aria-live="polite">
        {message}
      </p>
      <Hill sand={justFell ? 0 : s.sand} lean={s.lean} fell={justFell || over} />
      <p className="kit-sub">{over ? " " : `砂 ${s.sand}　${justFell ? "新しい山です" : LEAN_TEXT[s.lean]}`}</p>
      <div className="kit-row" style={myTurn ? undefined : { visibility: "hidden" }}>
        {[1, 2, 3].map((n) => (
          <button key={n} type="button" className="kit-btn is-big" disabled={!myTurn} onClick={() => onAction({ type: "take", n })}>
            {n}すくい
          </button>
        ))}
      </div>
    </GameFrame>
  );
}

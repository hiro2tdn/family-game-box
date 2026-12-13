import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { CAP, isOver, LIMIT, PEGS, roundCount, torqueOf, weightOf, type BalanceAction, type BalanceState } from "./rules";
import "./style.css";

const CX = 110;
const PIVOT_Y = 84;
const STEP = 19;
const BOX = 13;
/** おもりの色（重さごと。重いほど濃い） */
const SHADES = ["#b7c0cf", "#8e9ab0", "#6b7891", "#4b5873"];

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<BalanceState, BalanceAction>) {
  const over = isOver(state);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : state.turn);
  const last = state.last;
  // 倒れた直後は、倒れたてんびんを見せる（次の人が置くまで）
  const fellView = !!last?.fell && state.placed === 0 && state.load.every((ws) => ws.length === 0);
  const load = fellView && last ? last.load : state.load;
  const t = torqueOf(load);
  const angle = fellView ? Math.sign(t) * 24 : Math.max(-1.2, Math.min(1.2, t / LIMIT)) * 9;
  const w = weightOf(state.seed, state.round, state.placed);
  const w2 = weightOf(state.seed, state.round, state.placed + 1);
  let msg: string;
  if (over) msg = "全部のてんびんが終わりました";
  else if (fellView && last) msg = `倒れた！ ${playerLabels[last.seat]}に倒しが1つ`;
  else if (last) msg = `${playerLabels[last.seat]}が ${last.weight} を ${last.peg < 0 ? "左" : "右"}の${Math.abs(last.peg)}に置いた`;
  else msg = `左右の差が${LIMIT}をこえると倒れる`;
  return (
    <GameFrame className="balance" {...frame} scores={state.falls} unit="回" hint="置く場所を選ぶ">
      <p className="kit-sub">
        {Math.min(state.round + 1, roundCount(state.players))} / {roundCount(state.players)} 台目・左右の差 {Math.abs(torqueOf(state.load))} / {LIMIT}
      </p>
      <svg className="bl-scale" viewBox="0 0 220 130" aria-label={`てんびん。左右の差は${Math.abs(t)}`}>
        <rect x="0" y="118" width="220" height="12" fill="#c98d55" />
        <path d={`M${CX} ${PIVOT_Y} L${CX - 16} 118 H${CX + 16} Z`} fill="#c99a55" stroke="#26324f" strokeWidth="2" strokeLinejoin="round" />
        <g className={"bl-beam" + (fellView ? " is-fell" : "")} style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${PIVOT_Y}px` }}>
          <rect x={CX - 5.5 * STEP} y={PIVOT_Y - 3} width={11 * STEP} height="6" rx="3" fill="#7a4a1e" stroke="#26324f" strokeWidth="1.5" />
          {PEGS.map((p, i) => (
            <g key={p}>
              <line x1={CX + p * STEP} x2={CX + p * STEP} y1={PIVOT_Y + 3} y2={PIVOT_Y + 7} stroke="#26324f" strokeWidth="1.5" />
              <text x={CX + p * STEP} y={PIVOT_Y + 15} textAnchor="middle" fontSize="7" fill="#6b6f80">
                {Math.abs(p)}
              </text>
              {load[i].map((wt, k) => (
                <g key={k}>
                  <rect
                    x={CX + p * STEP - BOX / 2}
                    y={PIVOT_Y - 3 - (k + 1) * (BOX + 1)}
                    width={BOX}
                    height={BOX}
                    rx="2"
                    fill={SHADES[wt - 1]}
                    stroke="#26324f"
                    strokeWidth="1.2"
                  />
                  <text x={CX + p * STEP} y={PIVOT_Y - 3 - (k + 1) * (BOX + 1) + 9.5} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#fff">
                    {wt}
                  </text>
                </g>
              ))}
            </g>
          ))}
          <circle cx={CX} cy={PIVOT_Y} r="3" fill="#26324f" />
        </g>
      </svg>
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      <div className="bl-next" style={over ? { visibility: "hidden" } : undefined}>
        <span className="kit-sub">置くおもり</span>
        <span className="bl-weight" style={{ background: SHADES[w - 1] }}>
          {w}
        </span>
        <span className="kit-sub">次の人</span>
        <span className="bl-weight is-small" style={{ background: SHADES[w2 - 1] }}>
          {w2}
        </span>
      </div>
      {/* 置く場所のボタン（ほかの人の番でも場所を取っておく） */}
      <div className="bl-pegs" style={myTurn ? undefined : { visibility: "hidden" }}>
        {PEGS.map((p, i) => (
          <button key={p} type="button" className="kit-btn" disabled={!myTurn || state.load[i].length >= CAP} onClick={() => onAction({ type: "place", peg: p })} aria-label={`${p < 0 ? "左" : "右"}の${Math.abs(p)}`}>
            {Math.abs(p)}
          </button>
        ))}
      </div>
    </GameFrame>
  );
}

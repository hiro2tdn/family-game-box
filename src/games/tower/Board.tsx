import { useEffect, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import type { BoardProps } from "../../platform/types";
import { TimeBar, useClock } from "../../platform/ui/ChallengeBoard";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { isOver, swingAt, TURN_TIME, towerCount, W, widthOf, type Block, type TowerAction, type TowerState } from "./rules";

const BH = 6;
const H = 100;
/** 見せる段の数（高くなったら下は見せない） */
const VIEW = 11;
const COLORS = ["#d4463c", "#ec9a22", "#f2c230", "#3a9a5c", "#3f7fc8", "#8a5cc8"];
/** 崩れたタワーを見せる時間（ミリ秒） */
const FALL_MS = 1600;

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<TowerState, TowerAction>) {
  const over = isOver(state);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : state.turn);
  const key = `${state.tower}:${state.blocks.length}`;
  return (
    <GameFrame className="tower" {...frame} scores={state.falls} unit="回" hint="タップで落とす">
      <Turn key={key} turnKey={key} state={state} myTurn={myTurn} over={over} onAction={onAction} labels={playerLabels} />
    </GameFrame>
  );
}

function Turn({
  turnKey,
  state,
  myTurn,
  over,
  onAction,
  labels,
}: {
  turnKey: string;
  state: TowerState;
  myTurn: boolean;
  over: boolean;
  onAction: (a: TowerAction) => void;
  labels: string[];
}) {
  const last = state.last;
  // 崩れたら少しの間、崩れたタワーを見せる（この画面で見ていたときだけ）
  const [showFall, setShowFall] = useState(() => !!last?.fell && state.blocks.length === 1);
  useEffect(() => {
    if (!showFall) return;
    const id = window.setTimeout(() => setShowFall(false), FALL_MS);
    return () => window.clearTimeout(id);
  }, [showFall]);
  const active = !over && !showFall;
  const t = useClock(active);
  const n = state.blocks.length;
  const w = widthOf(state.seed, state.tower, n);
  const sent = useRef(false);
  const myX = swingAt(w, n, t);
  const drop = () => {
    if (!myTurn || !active || sent.current) return;
    sent.current = true;
    onAction({ type: "drop", x: myX });
  };
  useEffect(() => {
    if (myTurn && active && t >= TURN_TIME) drop();
  });
  // 番の人の動くつみきを、ほかの人にも見せる
  const ghosts = useGhosts<{ key: string; x: number }>(myTurn && active ? { key: turnKey, x: Math.round(myX * 10) / 10 } : null);
  const g = ghosts[state.turn];
  const x = myTurn ? myX : g && g.key === turnKey && typeof g.x === "number" ? g.x : null;

  const blocks: Block[] = showFall && last ? last.blocks : state.blocks;
  const view = blocks.slice(-VIEW);
  const base = blocks.length - view.length;
  let msg: string;
  if (over) msg = "全部のタワーが終わりました";
  else if (showFall && last) msg = `崩れた！ ${labels[last.seat]}に崩しが1つ`;
  else if (myTurn) msg = "ちょうどいいところでタップ！";
  else msg = `${labels[state.turn]}の番`;
  return (
    <>
      <p className="kit-sub">
        {Math.min(state.tower + 1, towerCount(state.players))} / {towerCount(state.players)} 本目・{n - 1}段
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "min(92cqw, 52cqh)", background: "#dcedf8", borderRadius: 12, touchAction: "manipulation" }}
        onPointerDown={drop}
        role="button"
        aria-label="落とす"
      >
        <rect y={H - 4} width={W} height="4" fill="#8bc46a" />
        <g style={showFall ? { transform: "rotate(14deg)", transformOrigin: "50% 96%", transition: "transform 0.6s ease-in" } : undefined}>
          {view.map((b, k) => (
            <rect
              key={base + k}
              x={b.x}
              y={H - 4 - (k + 1) * BH}
              width={b.w}
              height={BH - 0.6}
              rx="1"
              fill={base + k === 0 ? "#8a6a4a" : COLORS[(base + k) % COLORS.length]}
              stroke="#26324f"
              strokeWidth="0.4"
            />
          ))}
        </g>
        {active && x !== null && (
          <rect x={x} y={H - 4 - (view.length + 1) * BH - 6} width={w} height={BH - 0.6} rx="1" fill={COLORS[n % COLORS.length]} stroke="#26324f" strokeWidth="0.4" />
        )}
        {showFall && (
          <text x={W / 2} y="18" textAnchor="middle" fontSize="9" fontWeight="700" fill="#d4463c">
            崩れた！
          </text>
        )}
      </svg>
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      {/* 操作の欄は、ほかの人の番でも場所を取っておく（大きさを変えない） */}
      <div style={{ display: "grid", gap: 6, width: "min(88cqw, 300px)", visibility: myTurn && active ? undefined : "hidden" }}>
        <TimeBar left={TURN_TIME - t} total={TURN_TIME} />
        <button type="button" className="kit-btn is-primary is-big" onPointerDown={drop} disabled={!myTurn || !active}>
          落とす
        </button>
      </div>
    </>
  );
}

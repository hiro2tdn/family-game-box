import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { ACCELS, cellAt, COLS, isOver, ROWS, tryMove, type VectorAction, type VectorState } from "./rules";

const S = 10;

export function Board(props: BoardProps<VectorState, VectorAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  const me = s.turn;
  const targets = myTurn ? ACCELS.map(([ax, ay]) => ({ ax, ay, ...tryMove(s, me, ax, ay) })) : [];
  return (
    <GameFrame className="vector" {...frame} hint="光っている点から行き先を選んでね">
      <p className="kit-msg">{s.crashed >= 0 ? `${props.playerLabels[s.crashed] ?? ""}が止まった！` : "上のゴールをめざそう"}</p>
      <svg viewBox={`0 0 ${COLS * S} ${ROWS * S}`} style={{ height: "80cqh", maxWidth: "100cqw" }}>
        {Array.from({ length: ROWS }, (_, y) =>
          Array.from({ length: COLS }, (_, x) => {
            const ch = cellAt(x, y);
            const fill = ch === "#" ? "#5b8a4a" : ch === "F" ? ((x + y) % 2 ? "#26324f" : "#fff") : ch === "S" ? "#e8e1cc" : "#cfc7b0";
            return <rect key={`${x}-${y}`} x={x * S} y={y * S} width={S} height={S} fill={fill} />;
          }),
        )}
        {Array.from({ length: COLS }, (_, x) => Array.from({ length: ROWS }, (_, y) => (cellAt(x, y) === "#" ? null : <circle key={`d${x}-${y}`} cx={x * S + S / 2} cy={y * S + S / 2} r="0.8" fill="#8f876f" />)))}
        {s.trails.map((t, k) => (
          <polyline key={k} className={`seat-c${k}`} points={t.map(([x, y]) => `${x * S + S / 2},${y * S + S / 2}`).join(" ")} fill="none" stroke="var(--seat)" strokeWidth="1.2" strokeOpacity="0.7" />
        ))}
        {targets.map((t) => (
          <circle
            key={`${t.ax},${t.ay}`}
            cx={t.x * S + S / 2}
            cy={t.y * S + S / 2}
            r="3.2"
            fill={t.crash ? "#d4463c" : "#f2c230"}
            stroke="#26324f"
            strokeWidth="0.8"
            opacity={t.crash ? 0.55 : 1}
            style={{ cursor: "pointer" }}
            onClick={() => props.onAction({ type: "move", ax: t.ax, ay: t.ay })}
            role="button"
            aria-label={t.crash ? "ここは止まってしまう" : "ここへ行く"}
          />
        ))}
        {s.cars.map((c, k) => {
          // 同じ点にいる車は、少しずつ横にずらして全部見えるように
          const same = s.cars.map((o, j) => (o.x === c.x && o.y === c.y ? j : -1)).filter((j) => j >= 0);
          const dx = (same.indexOf(k) - (same.length - 1) / 2) * 3;
          return (
            <g key={k} className={`seat-c${k}`} transform={`translate(${c.x * S + S / 2 + dx} ${c.y * S + S / 2})`} style={{ pointerEvents: "none" }}>
              <rect x="-3.5" y="-4.5" width="7" height="9" rx="2" fill="var(--seat)" stroke="#26324f" strokeWidth="0.8" />
              {k === s.turn && !isOver(s) && <circle r="6" fill="none" stroke="#26324f" strokeWidth="0.6" strokeDasharray="1.5 1" />}
            </g>
          );
        })}
      </svg>
    </GameFrame>
  );
}

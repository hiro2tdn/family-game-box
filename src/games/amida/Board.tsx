import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { canAdd, isOver, LEVELS, LINES, PER_PLAYER, prizeOf, startOf, trace, type AmidaAction, type AmidaState } from "./rules";

const DX = 20;
const DY = 13;
const X = (l: number) => 10 + l * DX;
const Y = (lv: number) => 16 + (lv + 0.5) * DY;

export function Board(props: BoardProps<AmidaState, AmidaAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  const W = X(LINES - 1) + 10;
  const H = Y(LEVELS) + 14;
  const slots: { level: number; left: number }[] = [];
  if (myTurn) for (let level = 0; level < LEVELS; level++) for (let left = 0; left < LINES - 1; left++) if (canAdd(s, level, left)) slots.push({ level, left });
  return (
    <GameFrame className="amida" {...frame} scores={Array.from({ length: s.players }, (_x, p) => prizeOf(s, p))} unit="点（今）" hint="横の線を足すところをタッチ">
      <p className="kit-sub">
        線 {s.rungs.length} / {s.players * PER_PLAYER}本
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ height: "74cqh", maxWidth: "100cqw" }}>
        {Array.from({ length: LINES }, (_x, l) => (
          <line key={l} x1={X(l)} y1={Y(-0.5)} x2={X(l)} y2={Y(LEVELS - 0.5)} stroke="#26324f" strokeWidth="1.4" />
        ))}
        {s.rungs.map((g, k) => (
          <line key={k} className={`seat-c${g.by}`} x1={X(g.left)} y1={Y(g.level)} x2={X(g.left + 1)} y2={Y(g.level)} stroke="var(--seat)" strokeWidth="2" />
        ))}
        {Array.from({ length: s.players }, (_x, p) => {
          const t = trace(s.rungs, startOf(s, p));
          return (
            <g key={p} className={`seat-c${p}`}>
              <polyline points={t.path.map(([l, lv]) => `${X(l) + (p - 1.5) * 1.1},${Y(lv)}`).join(" ")} fill="none" stroke="var(--seat)" strokeWidth="0.8" strokeDasharray="2 1.5" opacity="0.8" />
              <circle cx={X(startOf(s, p))} cy="8" r="5" fill="var(--seat)" stroke="#26324f" strokeWidth="0.8" />
              <circle cx={X(startOf(s, p))} cy="8" r="4.6" fill="url(#g-ball)" />
            </g>
          );
        })}
        {s.prizes.map((pz, l) => (
          <g key={l}>
            <rect x={X(l) - 8} y={Y(LEVELS - 0.5) + 2} width="16" height="10" rx="2" fill={pz >= 6 ? "#f2c230" : pz < 0 ? "#f6c9c4" : "#fff"} stroke="#26324f" strokeWidth="0.6" />
            <text x={X(l)} y={Y(LEVELS - 0.5) + 9.5} textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#26324f">
              {pz}
            </text>
          </g>
        ))}
        {slots.map(({ level, left }) => (
          <rect key={`${level}-${left}`} x={X(left) + 2} y={Y(level) - 4} width={DX - 4} height="8" rx="2" fill="#f2c230" opacity="0.35" style={{ cursor: "pointer" }} onClick={() => props.onAction({ type: "rung", level, left })} role="button" aria-label={`${level + 1}だんめ ${left + 1}と${left + 2}の間`} />
        ))}
      </svg>
    </GameFrame>
  );
}

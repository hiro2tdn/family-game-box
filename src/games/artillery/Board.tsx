import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import "./style.css";
import { ANGLES, groundAt, HEARTS, isOver, POWERS, W, type ArtilleryAction, type ArtilleryState } from "./rules";

const H = 70;

export function Board(props: BoardProps<ArtilleryState, ArtilleryAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  const [dir, setDir] = useState<1 | -1>(1);
  const [angle, setAngle] = useState(35);
  const [power, setPower] = useState(3);
  const ground = `M0 ${H} ` + s.ground.map((g, i) => `L${i} ${H - g}`).join(" ") + ` L${W} ${H}z`;
  const path = s.last?.path.map(([x, y]) => `${x},${H - y}`).join(" ");
  const land = s.last?.path[s.last.path.length - 1];
  return (
    <GameFrame className="artillery" {...frame} scores={s.hearts} unit="ハート" hint="向き・角度・強さをえらんで投げよう">
      <p className="kit-sub">風：{s.wind === 0 ? "なし" : `${s.wind > 0 ? "右へ" : "左へ"} ${Math.abs(s.wind)}`}　ハートは1人{HEARTS}つ</p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100cqw", maxHeight: "34cqh", background: "#dcedf8", borderRadius: 12 }}>
        <path d={ground} fill="#f3f6fa" stroke="#9fb3c8" strokeWidth="0.6" />
        {path && <polyline points={path} fill="none" stroke="#26324f" strokeWidth="0.5" strokeDasharray="1.2 1" />}
        {land && <circle cx={land[0]} cy={H - land[1]} r="2.2" fill="#fff" stroke="#26324f" strokeWidth="0.5" />}
        {s.x.map((x, k) => {
          const y = H - groundAt(s, x);
          return (
            <g key={k} transform={`translate(${x} ${y})`} opacity={s.hearts[k] <= 0 ? 0.3 : 1} className={`seat-c${k}`}>
              <rect x="-3" y="-7" width="6" height="7" rx="2" fill="var(--seat)" stroke="#26324f" strokeWidth="0.5" />
              <circle cx="0" cy="-9" r="2.6" fill="#f6d7b8" stroke="#26324f" strokeWidth="0.5" />
              {s.last?.hit.includes(k) && (
                <text y="-13" textAnchor="middle" fontSize="5" fill="#d4463c" fontWeight="700">
                  あたり
                </text>
              )}
              {k === s.turn && !isOver(s) && <path d="M-2 -17 h4 l-2 3z" fill="#d4463c" />}
            </g>
          );
        })}
      </svg>
      <div className="kit-panel art-ctl" style={{ width: "min(100cqw, 360px)", display: "grid", gap: 4 }}>
        <div className="kit-row">
          <span className="kit-sub">向き</span>
          {([-1, 1] as const).map((d) => (
            <button key={d} type="button" className={"kit-btn" + (dir === d ? " is-selected" : "")} onClick={() => setDir(d)} disabled={!myTurn}>
              {d < 0 ? "左へ" : "右へ"}
            </button>
          ))}
        </div>
        <div className="kit-row">
          <span className="kit-sub">角度</span>
          {ANGLES.map((a) => (
            <button key={a} type="button" className={"kit-btn" + (angle === a ? " is-selected" : "")} onClick={() => setAngle(a)} disabled={!myTurn}>
              {a}°
            </button>
          ))}
        </div>
        <div className="kit-row">
          <span className="kit-sub">強さ</span>
          {POWERS.map((p) => (
            <button key={p} type="button" className={"kit-btn" + (power === p ? " is-selected" : "")} onClick={() => setPower(p)} disabled={!myTurn}>
              {p}
            </button>
          ))}
        </div>
        <button type="button" className="kit-btn is-primary" disabled={!myTurn} onClick={() => props.onAction({ type: "throw", dir, angle, power })}>
          なげる
        </button>
      </div>
    </GameFrame>
  );
}

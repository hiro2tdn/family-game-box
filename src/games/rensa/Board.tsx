import { useEffect, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { alive, CAP, colorsOf, COLS, dropped, fall, fallInterval, isOver, JUNK, ROWS, shift, spawn, SPAWN_X, type Grid, type Piece, type RensaAction, type RensaState } from "./rules";
import "./style.css";

const S = 10;
const BW = COLS * S;
const BH = ROWS * S;
const SIDE = 22;
const FILL = ["#e0473d", "#f2b630", "#3a9a5c", "#3f7fc8", "#9aa3b5"];
const DARK = ["#8f2620", "#9a6a10", "#1f5c37", "#21487a", "#5d6678"];

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<RensaState, RensaAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const seat = myPlayer ?? 0;
  const colors = colorsOf(s.seed);
  const n = s.count[seat];
  const grid = s.grids[seat];
  const out = s.outs.includes(seat);
  const playing = me !== null && !over && !out && n < CAP;
  const fresh = s.count.every((c) => c === 0);
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && me !== null, () => setGo(true));
  const ready = go || !fresh;

  // 落ちているドロップ（この画面だけ）。落とした数が変わったら次のドロップ
  const piece = useRef<{ n: number; p: Piece; t: number } | null>(null);
  const sent = useRef(-1);
  const [, setTick] = useState(0);
  if (playing && ready && (!piece.current || piece.current.n !== n)) piece.current = { n, p: spawn(colors[n % colors.length]), t: 0 };
  const send = (x: number) => {
    if (sent.current === n) return;
    sent.current = n;
    onAction({ type: "drop", x });
  };
  const live = playing && ready && sent.current !== n;
  const liveRef = useRef({ live, grid, n, send });
  liveRef.current = { live, grid, n, send };
  useEffect(() => {
    let id = 0;
    let prev = performance.now();
    const step = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      const L = liveRef.current;
      const cur = piece.current;
      if (L.live && cur && cur.n === L.n) {
        cur.t += dt;
        if (cur.t >= fallInterval(L.n)) {
          cur.t = 0;
          const q = fall(L.grid, cur.p);
          if (q) cur.p = q;
          else L.send(cur.p.x);
        }
      }
      setTick((k) => k + 1);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, []);
  const control = (kind: "left" | "right" | "drop") => {
    const cur = piece.current;
    if (!live || !cur) return;
    if (kind === "drop") return send(cur.p.x);
    const q = shift(grid, cur.p, kind === "left" ? -1 : 1);
    if (q) cur.p = q;
    setTick((k) => k + 1);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = ({ ArrowLeft: "left", ArrowRight: "right", ArrowDown: "drop", " ": "drop" } as const)[e.key as "ArrowLeft"];
      if (!k) return;
      e.preventDefault();
      control(k);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // 連鎖の表示（自分の直前の1手）
  const last = s.last[seat];
  const [shown, setShown] = useState<{ n: number; at: number } | null>(null);
  useEffect(() => {
    if (last && last.chain >= 1) setShown({ n: last.n, at: performance.now() });
  }, [last?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const showChain = shown && last && shown.n === last.n && performance.now() - shown.at < 1400 ? last : null;

  const cur = live ? piece.current : null;
  const ghost = cur ? dropped(grid, cur.p) : null;
  const upcoming = [0, 1, 2].map((k) => colors[(n + (live ? 1 : 0) + k) % colors.length]);
  const others = Array.from({ length: s.players }, (_, p) => p).filter((p) => p !== seat);
  const left = alive(s);
  let note = "";
  if (over) note = left.length === 1 ? `${playerLabels[left[0]]}の勝ち！` : "おしまい！";
  else if (out) note = "アウト！";
  return (
    <GameFrame
      className="rensa"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : left}
      notes={Array.from({ length: s.players }, (_, p) => (s.outs.includes(p) ? "アウト" : s.pending[p] > 0 ? `じゃま${s.pending[p]}` : undefined))}
      hint={playing ? "3つそろえて消すと、ほかの人にじゃまが落ちる！" : "ほかの人を待っています"}
      countdown={{ count, note: "最後まで残った人の勝ち" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="rs-others">
        {others.map((p) => (
          <div key={p} className={`rs-other seat-c${p}` + (s.outs.includes(p) ? " is-out" : "")}>
            <svg viewBox={`0 0 ${BW} ${BH}`} role="img" aria-label={`${playerLabels[p]}の盤`}>
              <GridView grid={s.grids[p]} />
            </svg>
            <span className="rs-other-name">{playerLabels[p]}</span>
          </div>
        ))}
      </div>
      <svg viewBox={`0 0 ${BW + SIDE} ${BH}`} className={"rs-board" + (out ? " is-out" : "")} role="img" aria-label="ドロップを積むところ">
        <GridView grid={grid} />
        <rect x={SPAWN_X * S + 1} y="1" width={S - 2} height={S - 2} rx="1.5" fill="none" stroke="rgba(224,71,61,0.55)" strokeWidth="0.6" strokeDasharray="1.5 1" />
        {ghost && <rect x={ghost.x * S + S * 0.3} y={ghost.y * S + S * 0.3} width={S * 0.4} height={S * 0.4} rx="0.8" fill={FILL[ghost.color]} opacity="0.45" />}
        {cur && <Drop x={cur.p.x} y={cur.p.y} color={cur.p.color} />}
        {showChain && (
          <text x={BW / 2} y={BH * 0.4} textAnchor="middle" className="rs-chain">
            {showChain.chain >= 2 ? `${showChain.chain}連鎖！` : "消えた！"}
          </text>
        )}
        {note && (
          <text x={BW / 2} y={BH * 0.55} textAnchor="middle" className="rs-chain">
            {note}
          </text>
        )}
        <g transform={`translate(${BW + 3} 0)`}>
          <text x={SIDE / 2 - 1.5} y="7" textAnchor="middle" className="rs-label">次</text>
          <rect x="3" y="10" width={SIDE - 9} height={S * 2.6 + 4} rx="2" fill="#eef2f8" />
          <Drop x={0} y={0} color={upcoming[0]} ox={SIDE / 2 - 1.5 - S / 2} oy={12} />
          <Drop x={0} y={0} color={upcoming[1]} ox={SIDE / 2 - 1.5 - S * 0.3} oy={12 + S + 1} scale={0.6} />
          <Drop x={0} y={0} color={upcoming[2]} ox={SIDE / 2 - 1.5 - S * 0.3} oy={12 + S * 1.6 + 2} scale={0.6} />
          <text x={SIDE / 2 - 1.5} y="56" textAnchor="middle" className="rs-label">じゃま</text>
          <text x={SIDE / 2 - 1.5} y="66" textAnchor="middle" className="rs-num">{s.pending[seat]}</text>
        </g>
      </svg>
      <div className="rs-pad">
        <button type="button" className="kit-btn" aria-label="左へ" disabled={!live} onPointerDown={() => control("left")}>
          ◀
        </button>
        <button type="button" className="kit-btn" aria-label="右へ" disabled={!live} onPointerDown={() => control("right")}>
          ▶
        </button>
        <button type="button" className="kit-btn is-primary" aria-label="落とす" disabled={!live} onPointerDown={() => control("drop")}>
          ▼
        </button>
      </div>
    </GameFrame>
  );
}

function GridView({ grid }: { grid: Grid }) {
  return (
    <>
      <rect width={BW} height={BH} rx="2" fill="#26324f" />
      {Array.from({ length: COLS - 1 }, (_, i) => (
        <line key={i} x1={(i + 1) * S} x2={(i + 1) * S} y1="0" y2={BH} stroke="rgba(255,255,255,0.06)" strokeWidth="0.4" />
      ))}
      {grid.map((c, i) => (c < 0 ? null : <Drop key={i} x={i % COLS} y={Math.floor(i / COLS)} color={c} />))}
    </>
  );
}

/** ドロップ1つ。色ごとにちがう白い印（色が見分けにくくても分かるように）。じゃまドロップは灰色で ✕ */
function Drop({ x, y, color, ox = 0, oy = 0, scale = 1 }: { x: number; y: number; color: number; ox?: number; oy?: number; scale?: number }) {
  const r = S * 0.45 * scale;
  const cx = ox + x * S * scale + (S * scale) / 2;
  const cy = oy + y * S * scale + (S * scale) / 2;
  const m = r * 0.38;
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={r * 0.45} fill={FILL[color]} stroke={DARK[color]} strokeWidth={0.6} />
      <rect x={-r * 0.7} y={-r * 0.78} width={r * 0.7} height={r * 0.22} rx={r * 0.11} fill="#fff" opacity="0.55" />
      {color === 0 && <circle r={m} fill="#fff" opacity="0.85" />}
      {color === 1 && <path d={`M0 ${-m * 1.2} L${m * 1.1} ${m * 0.8} L${-m * 1.1} ${m * 0.8}Z`} fill="#fff" opacity="0.85" />}
      {color === 2 && <rect x={-m} y={-m} width={m * 2} height={m * 2} fill="#fff" opacity="0.85" />}
      {color === 3 && <path d={`M0 ${-m * 1.3} L${m * 1.1} 0 L0 ${m * 1.3} L${-m * 1.1} 0Z`} fill="#fff" opacity="0.85" />}
      {color === JUNK && <path d={`M${-m} ${-m} L${m} ${m} M${m} ${-m} L${-m} ${m}`} stroke="#fff" strokeWidth={m * 0.5} opacity="0.85" />}
    </g>
  );
}

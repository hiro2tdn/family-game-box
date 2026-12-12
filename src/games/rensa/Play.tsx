import { useEffect, useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import {
  cellsOf,
  clearCells,
  COLS,
  dropped,
  emptyGrid,
  fall,
  fallInterval,
  fits,
  groupsToPop,
  lock,
  pairsOf,
  popPoints,
  resolveAll,
  rotate,
  ROWS,
  settle,
  shift,
  spawn,
  TIME,
  type Grid,
  type Piece,
} from "./rules";
import "./style.css";

const S = 10;
const BW = COLS * S;
const BH = ROWS * S;
const SIDE = 26;
const W = BW + SIDE;
const H = BH;
/** 消えるまでの間（秒） */
const POP_TIME = 0.45;
const FILL = ["#e0473d", "#f2b630", "#3a9a5c", "#3f7fc8"];
const DARK = ["#8f2620", "#9a6a10", "#1f5c37", "#21487a"];

interface Game {
  grid: Grid;
  piece: Piece | null;
  next: number;
  fallT: number;
  popping: number[];
  popT: number;
  chain: number;
  score: number;
  best: number;
  /** 連鎖の表示（数と、出た時刻） */
  shown: { chain: number; t: number } | null;
  over: boolean;
}

export function Play({ seed, onDone }: ChallengePlayProps) {
  const pairs = useMemo(() => pairsOf(seed), [seed]);
  const [, setTick] = useState(0);
  const g = useRef<Game>({ grid: emptyGrid(), piece: spawn(pairs[0]), next: 1, fallT: 0, popping: [], popT: 0, chain: 0, score: 0, best: 0, shown: null, over: false });
  const sent = useRef(false);
  const finish = (score: number) => {
    if (sent.current) return;
    sent.current = true;
    g.current.over = true;
    setTick((n) => n + 1);
    setTimeout(() => onDone(score), 1000);
  };
  // 時間切れ：とちゅうの連鎖は最後まで数える
  const left = useTimeLimit(TIME, () => {
    const s = g.current;
    const rest = s.popping.length ? resolveAll(clearCells(s.grid, s.popping), s.chain).points : 0;
    finish(s.score + rest);
  });
  const elapsed = useRef(0);
  elapsed.current = TIME - left;
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // 次の組を出す（出せなければおしまい）
  const nextPiece = (s: Game) => {
    const p = spawn(pairs[s.next % pairs.length]);
    s.next++;
    s.chain = 0;
    s.fallT = 0;
    if (!fits(s.grid, p)) {
      s.piece = null;
      finishRef.current(s.score);
    } else s.piece = p;
  };
  // 着地：おいて、浮いた分を落とし、消えるものを探す
  const land = (s: Game, p: Piece) => {
    s.grid = settle(lock(s.grid, p));
    s.piece = null;
    checkPops(s);
  };
  const checkPops = (s: Game) => {
    const groups = groupsToPop(s.grid);
    if (groups.length) {
      s.chain++;
      s.popping = groups.flat();
      s.popT = 0;
      s.score += popPoints(s.popping.length, s.chain);
      s.best = Math.max(s.best, s.chain);
      s.shown = { chain: s.chain, t: elapsed.current };
    } else nextPiece(s);
  };

  useEffect(() => {
    let id = 0;
    let prev = performance.now();
    const step = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      const s = g.current;
      if (!s.over) {
        if (s.popping.length) {
          s.popT += dt;
          if (s.popT >= POP_TIME) {
            s.grid = clearCells(s.grid, s.popping);
            s.popping = [];
            checkPops(s);
          }
        } else if (s.piece) {
          s.fallT += dt;
          if (s.fallT >= fallInterval(elapsed.current)) {
            s.fallT = 0;
            const q = fall(s.grid, s.piece);
            if (q) s.piece = q;
            else land(s, s.piece);
          }
        }
      }
      setTick((n) => n + 1);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const control = (kind: "left" | "right" | "rotate" | "drop") => {
    const s = g.current;
    if (s.over || !s.piece) return;
    const p = s.piece;
    if (kind === "drop") land(s, dropped(s.grid, p));
    else {
      const q = kind === "rotate" ? rotate(s.grid, p) : shift(s.grid, p, kind === "left" ? -1 : 1);
      if (q) s.piece = q;
    }
    setTick((n) => n + 1);
  };
  // パソコンでは矢印キーでも動かせる
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "rotate", ArrowDown: "drop", " ": "drop" } as const)[e.key as "ArrowLeft"];
      if (!k) return;
      e.preventDefault();
      control(k);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const s = g.current;
  const popping = new Set(s.popping);
  const blink = s.popping.length > 0 && Math.floor(s.popT * 12) % 2 === 0;
  const ghost = s.piece ? dropped(s.grid, s.piece) : null;
  const nextPair = pairs[s.next % pairs.length];
  const after = pairs[(s.next + 1) % pairs.length];
  const showChain = s.shown && s.shown.chain >= 2 && elapsed.current - s.shown.t < 1.4 ? s.shown.chain : 0;
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <svg viewBox={`0 0 ${W} ${H}`} className="rs-board" role="img" aria-label="ドロップを積むところ">
        <rect width={BW} height={BH} rx="2" fill="#26324f" />
        {Array.from({ length: COLS - 1 }, (_, i) => (
          <line key={i} x1={(i + 1) * S} x2={(i + 1) * S} y1="0" y2={BH} stroke="rgba(255,255,255,0.06)" strokeWidth="0.4" />
        ))}
        {/* 出てくるところ（ここがうまると、おしまい） */}
        <rect x={2 * S + 1} y="1" width={S - 2} height={S - 2} rx="1.5" fill="none" stroke="rgba(224,71,61,0.55)" strokeWidth="0.6" strokeDasharray="1.5 1" />
        {ghost &&
          cellsOf(ghost).map(([x, y], k) => (y >= 0 ? <circle key={`g${k}`} cx={x * S + S / 2} cy={y * S + S / 2} r={S * 0.2} fill={FILL[ghost.colors[k]]} opacity="0.45" /> : null))}
        {s.grid.map((c, i) => (c < 0 || (popping.has(i) && blink) ? null : <Drop key={i} x={i % COLS} y={Math.floor(i / COLS)} color={c} pop={popping.has(i)} />))}
        {s.piece && cellsOf(s.piece).map(([x, y], k) => (y >= 0 ? <Drop key={`p${k}`} x={x} y={y} color={s.piece!.colors[k]} /> : null))}
        {showChain > 0 && (
          <text x={BW / 2} y={BH * 0.4} textAnchor="middle" className="rs-chain">
            {showChain}連鎖！
          </text>
        )}
        {s.over && (
          <text x={BW / 2} y={BH * 0.4} textAnchor="middle" className="rs-chain">
            おしまい！
          </text>
        )}
        {/* 右の欄：点・次・その次・一番の連鎖 */}
        <g transform={`translate(${BW + 3} 0)`}>
          <text x={SIDE / 2 - 1.5} y="7" textAnchor="middle" className="rs-label">点</text>
          <text x={SIDE / 2 - 1.5} y="16" textAnchor="middle" className="rs-num">{s.score}</text>
          <text x={SIDE / 2 - 1.5} y="30" textAnchor="middle" className="rs-label">次</text>
          <rect x="3" y="33" width={SIDE - 9} height={S * 2 + 4} rx="2" fill="#eef2f8" />
          <Drop x={0} y={0} color={nextPair[1]} ox={SIDE / 2 - 1.5 - S / 2} oy={35} />
          <Drop x={0} y={1} color={nextPair[0]} ox={SIDE / 2 - 1.5 - S / 2} oy={35} />
          <rect x="6" y="61" width={SIDE - 15} height={S * 1.3 + 3} rx="2" fill="#eef2f8" />
          <Drop x={0} y={0} color={after[1]} ox={SIDE / 2 - 1.5 - S * 0.3} oy={62} scale={0.6} />
          <Drop x={0} y={1} color={after[0]} ox={SIDE / 2 - 1.5 - S * 0.3} oy={62} scale={0.6} />
          <text x={SIDE / 2 - 1.5} y="92" textAnchor="middle" className="rs-label">一番の</text>
          <text x={SIDE / 2 - 1.5} y="99" textAnchor="middle" className="rs-label">連鎖</text>
          <text x={SIDE / 2 - 1.5} y="109" textAnchor="middle" className="rs-num">{s.best}</text>
        </g>
      </svg>
      <div className="rs-pad">
        <button type="button" className="kit-btn" aria-label="左へ" onPointerDown={() => control("left")}>
          ◀
        </button>
        <button type="button" className="kit-btn" onPointerDown={() => control("rotate")}>
          回す
        </button>
        <button type="button" className="kit-btn" aria-label="右へ" onPointerDown={() => control("right")}>
          ▶
        </button>
        <button type="button" className="kit-btn is-primary" aria-label="落とす" onPointerDown={() => control("drop")}>
          ▼
        </button>
      </div>
    </>
  );
}

/** ドロップ1つ。色ごとにちがう白い印（色が見分けにくくても分かるように） */
function Drop({ x, y, color, pop = false, ox = 0, oy = 0, scale = 1 }: { x: number; y: number; color: number; pop?: boolean; ox?: number; oy?: number; scale?: number }) {
  const r = S * 0.45 * scale;
  const cx = ox + x * S * scale + (S * scale) / 2;
  const cy = oy + y * S * scale + (S * scale) / 2;
  const m = r * 0.38;
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <circle r={r} fill={FILL[color]} stroke={pop ? "#fff" : DARK[color]} strokeWidth={pop ? 1 : 0.6} />
      <ellipse cx={-r * 0.35} cy={-r * 0.4} rx={r * 0.28} ry={r * 0.18} fill="#fff" opacity="0.55" />
      {color === 0 && <circle r={m} fill="#fff" opacity="0.85" />}
      {color === 1 && <path d={`M0 ${-m * 1.2} L${m * 1.1} ${m * 0.8} L${-m * 1.1} ${m * 0.8}Z`} fill="#fff" opacity="0.85" />}
      {color === 2 && <rect x={-m} y={-m} width={m * 2} height={m * 2} fill="#fff" opacity="0.85" />}
      {color === 3 && <path d={`M0 ${-m * 1.3} L${m * 1.1} 0 L0 ${m * 1.3} L${-m * 1.1} 0Z`} fill="#fff" opacity="0.85" />}
    </g>
  );
}

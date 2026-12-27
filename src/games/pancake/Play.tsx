import { useEffect, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import { useTilt } from "../../platform/sensor";
import type { ChallengePlayProps, ChallengeShotProps } from "../../platform/ui/ChallengeBoard";
import { catches, COUNT, dropsOf, MISSES, PLATE_W, toppleAt, W, type Layer } from "./rules";
import "./style.css";

/** 遊ぶところの高さ（幅は W） */
const H = 140;
/** パンケーキ1枚の厚さ */
const LH = 5;
/** お皿の上の面の高さ（画面の上から） */
const PLATE_Y = 120;
/** 積んだ山の一番上を、画面のこの高さより上に行かせない（それより高くなったら、見る位置を上げる） */
const TOP_Y = 66;
/** お皿の真ん中が動ける範囲 */
const PLATE_MIN = 12;
const PLATE_MAX = W - 12;
/** この角度（度）まで傾けると、お皿が端まで行く */
const FULL_TILT = 25;

/** 落ちていくパンケーキ（受け止められなかった・崩れた）。高さはお皿の上からの高さ */
interface Falling {
  x: number;
  y: number;
  w: number;
  vy: number;
  vx: number;
  spin: number;
}

interface Sim {
  t: number;
  plate: number;
  stack: Layer[];
  /** 次に降らせるパンケーキの番号 */
  next: number;
  /** 降っている途中のパンケーキ（番号と高さ） */
  air: { i: number; y: number }[];
  falling: Falling[];
  misses: number;
  /** 見る位置（お皿の上からの高さを、どれだけ下にずらすか） */
  cam: number;
  /** 直前に落としたときの時刻（「落ちた！」を少し見せる） */
  oopsAt: number;
  done: boolean;
}

export function Play({ seed, onDone }: ChallengePlayProps) {
  const drops = useRef(dropsOf(seed)).current;
  const sim = useRef<Sim>({ t: 0, plate: W / 2, stack: [], next: 0, air: [], falling: [], misses: 0, cam: 0, oopsAt: -9, done: false });
  const [, setFrame] = useState(0);
  // お皿の位置は、スマホの左右の傾き（センサーがないときは、指で引っぱると傾けたことになる）
  const tilt = useTilt({ degPerPx: 0.2 });
  const read = useRef(tilt.read);
  read.current = tilt.read;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let id = 0;
    let last = performance.now();
    let timer = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sim.current;
      if (!s.done) {
        const want = clampPlate(W / 2 + (read.current().gamma / FULL_TILT) * (PLATE_MAX - W / 2));
        s.plate += (want - s.plate) * Math.min(1, dt * 14);
      }
      step(s, dt, drops);
      if (s.done && !timer) {
        timer = window.setTimeout(() => done.current(s.stack.length, s.stack.map((l) => [Math.round(l.dx), l.w])), 1400);
      }
      setFrame((f) => f + 1);
      if (!s.done || s.falling.length > 0) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(timer);
    };
  }, [drops]);

  const s = sim.current;
  const ghosts = useGhosts<{ n: number; m: number }>({ n: s.stack.length, m: s.misses });
  /** お皿の上の高さ h を、画面の上からの位置に */
  const yOf = (h: number) => PLATE_Y - h + s.cam;
  const left = COUNT - s.next + s.air.length;
  const oops = s.t - s.oopsAt < 0.9;

  return (
    <div className="pk-play">
      <div className="pk-others" aria-label="ほかの人">
        {Object.entries(ghosts).map(([seat, g]) => (
          <span key={seat} className={`pk-other seat-c${seat}`}>
            <i />
            {typeof g?.n === "number" ? g.n : 0}枚
          </span>
        ))}
      </div>
      <svg
        className="pk-field"
        viewBox={`0 0 ${W} ${H}`}
        aria-label={`パンケーキ ${s.stack.length}枚`}
        {...tilt.drag}
      >
        <defs>
          <linearGradient id="pk-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fdf1dc" />
            <stop offset="1" stopColor="#fbe3c0" />
          </linearGradient>
        </defs>
        <rect width={W} height={H} fill="url(#pk-sky)" />
        {/* 高さの目もり（10枚ごと） */}
        {[10, 20, 30].map((n) => {
          const y = yOf(n * LH);
          return y > 0 && y < H ? (
            <g key={n}>
              <line x1="0" x2="6" y1={y} y2={y} stroke="#c9a57a" strokeWidth="0.6" />
              <text x="1" y={y - 1.2} fontSize="5.5" fill="#a07a50">{n}</text>
            </g>
          ) : null;
        })}
        {/* お皿と、積んだパンケーキ */}
        <g transform={`translate(${s.plate} 0)`}>
          {/* 両手で持ったお皿（親指はお皿のふちの上） */}
          <Hands y={yOf(0)} part="arms" />
          <Plate y={yOf(0)} />
          <Hands y={yOf(0)} part="thumbs" />
          {s.stack.map((l, i) => (
            <Cake key={i} x={l.dx} y={yOf((i + 1) * LH)} w={l.w} top={i === s.stack.length - 1} />
          ))}
        </g>
        {/* 降ってくるパンケーキ */}
        {s.air.map((a) => (
          <Cake key={`a${a.i}`} x={drops[a.i].x} y={yOf(a.y + LH)} w={drops[a.i].w} />
        ))}
        {/* 落ちていくパンケーキ */}
        {s.falling.map((f, i) => (
          <g key={`f${i}`} transform={`rotate(${f.spin} ${f.x} ${yOf(f.y + LH / 2)})`}>
            <Cake x={f.x} y={yOf(f.y + LH)} w={f.w} />
          </g>
        ))}
        {oops && (
          <text x={W / 2} y="22" textAnchor="middle" fontSize="11" fontWeight="700" fill="#d4463c" stroke="#fff" strokeWidth="0.6" paintOrder="stroke">
            落ちた！
          </text>
        )}
      </svg>
      <div className="pk-status">
        <span className="pk-count">
          <strong>{s.stack.length}</strong>枚
        </span>
        <span className="pk-lives" aria-label={`落とせるのは あと${MISSES - s.misses}回`}>
          {Array.from({ length: MISSES }, (_, i) => (
            <svg key={i} viewBox="-6 -4 12 8" className={i < MISSES - s.misses ? "" : "is-lost"}>
              <Cake x={0} y={-2.5} w={11} />
            </svg>
          ))}
        </span>
        <span className="pk-left">残り {left}枚</span>
      </div>
      <p className="kit-lead pk-hint">{s.done ? "おしまい！" : "スマホを左右に傾けて、受け止めてね"}</p>
    </div>
  );
}

const clampPlate = (x: number) => Math.max(PLATE_MIN, Math.min(PLATE_MAX, x));

/** 1こま進める */
function step(s: Sim, dt: number, drops: ReturnType<typeof dropsOf>) {
  s.t += dt;
  // 落ちていくものは、画面の下に消えるまで
  s.falling = s.falling
    .map((f) => ({ ...f, y: f.y + f.vy * dt, x: f.x + f.vx * dt, vy: f.vy - 260 * dt, spin: f.spin + f.vx * dt * 6 }))
    .filter((f) => PLATE_Y - f.y + s.cam < 160);
  // 見る位置は、山の一番上が TOP_Y より上に行かないように、なめらかに
  const want = Math.max(0, s.stack.length * LH - (PLATE_Y - TOP_Y));
  s.cam += (want - s.cam) * Math.min(1, dt * 4);
  if (s.done) return;

  // 降らせ始める（画面の上の外から）
  while (s.next < drops.length && drops[s.next].at <= s.t) {
    s.air.push({ i: s.next, y: PLATE_Y + s.cam + 4 });
    s.next++;
  }
  const air: Sim["air"] = [];
  for (const a of s.air) {
    const d = drops[a.i];
    const y = a.y - d.v * dt;
    const top = s.stack.length * LH;
    if (y > top) {
      air.push({ i: a.i, y });
      continue;
    }
    const dx = Math.round((d.x - s.plate) * 10) / 10;
    if (!catches(s.stack, dx)) {
      // はみ出した：そのまま落ちていく（はみ出した側へ）
      const side = Math.sign(dx - (s.stack.length > 0 ? s.stack[s.stack.length - 1].dx : 0)) || 1;
      s.falling.push({ x: d.x, y: top, w: d.w, vy: 0, vx: side * 18, spin: 0 });
      miss(s);
      continue;
    }
    const stack = [...s.stack, { dx, w: d.w }];
    const at = toppleAt(stack);
    if (at < 0) {
      s.stack = stack;
      continue;
    }
    // 崩れた：その段から上が、かたむいた側へ落ちる
    const fallen = stack.slice(at);
    const c = fallen.reduce((a, l) => a + l.dx * l.w, 0) / fallen.reduce((a, l) => a + l.w, 0);
    const side = Math.sign(c - (at > 0 ? stack[at - 1].dx : 0)) || 1;
    fallen.forEach((l, k) => s.falling.push({ x: s.plate + l.dx, y: (at + k) * LH, w: l.w, vy: 10 + k * 6, vx: side * (16 + k * 5), spin: 0 }));
    s.stack = stack.slice(0, at);
    miss(s);
  }
  s.air = air;
  if (s.misses >= MISSES || (s.next >= drops.length && s.air.length === 0)) s.done = true;
}

function miss(s: Sim) {
  s.misses++;
  s.oopsAt = s.t;
}

/** パンケーキ1枚（x は真ん中、y は上の面） */
function Cake({ x, y, w, top = false }: { x: number; y: number; w: number; top?: boolean }) {
  return (
    <g className="pk-cake">
      <rect x={x - w / 2} y={y} width={w} height={LH} rx={2.4} fill="#e3a752" stroke="#26324f" strokeWidth="0.6" />
      <rect x={x - w / 2 + 1.2} y={y + 0.7} width={w - 2.4} height={1.5} rx={0.75} fill="#f7d79a" />
      {top && <rect x={x - 3} y={y - 1.4} width={6} height={2.2} rx={0.6} fill="#fbe9a0" stroke="#26324f" strokeWidth="0.45" />}
    </g>
  );
}

/** お皿を持つ両手（y はお皿の上の面）。arms は腕と手（お皿の下）、thumbs は親指（お皿の上） */
function Hands({ y, part }: { y: number; part: "arms" | "thumbs" }) {
  const ink = "#26324f";
  const skin = "#f4c9a2";
  return (
    <g>
      {[-1, 1].map((side) => {
        const x = side * (PLATE_W / 2 - 1);
        return part === "arms" ? (
          <g key={side}>
            {/* 袖（画面の下の外へ） */}
            <path d={`M${x - 4.5} ${y + 7} L${x + side * 6 - 5} ${y + 40} L${x + side * 6 + 5} ${y + 40} L${x + 4.5} ${y + 7} Z`} fill="#3f7fc8" stroke={ink} strokeWidth="0.6" />
            <rect x={x - 5} y={y + 1.5} width={10} height={7} rx={3.2} fill={skin} stroke={ink} strokeWidth="0.6" />
          </g>
        ) : (
          <ellipse key={side} cx={x - side * 1.5} cy={y + 1.6} rx={3} ry={1.6} fill={skin} stroke={ink} strokeWidth="0.55" />
        );
      })}
    </g>
  );
}

/** お皿（y は上の面） */
function Plate({ y }: { y: number }) {
  return (
    <g>
      <ellipse cx={0} cy={y + 2.2} rx={PLATE_W / 2 + 2} ry={2.6} fill="#ffffff" stroke="#26324f" strokeWidth="0.6" />
      <rect x={-PLATE_W / 2 + 6} y={y + 3.4} width={PLATE_W - 12} height={1.6} rx={0.8} fill="#e4e8f0" stroke="#26324f" strokeWidth="0.5" />
    </g>
  );
}

/** ラウンドの結果の絵：お皿に残ったパンケーキの山 */
export function Shot({ shot }: ChallengeShotProps) {
  const layers = Array.isArray(shot)
    ? shot.filter((l): l is [number, number] => Array.isArray(l) && typeof l[0] === "number" && typeof l[1] === "number").slice(0, COUNT)
    : [];
  // 高い山は、つぶして収める
  const lh = Math.min(LH, 54 / Math.max(1, layers.length));
  const k = lh / LH;
  return (
    <svg viewBox="0 0 100 70" aria-label={`パンケーキ ${layers.length}枚`}>
      <g transform={`translate(50 0)`}>
        <Plate y={62} />
        {layers.map(([dx, w], i) => (
          <g key={i} transform={`translate(0 ${62 - (i + 1) * lh}) scale(1 ${k})`}>
            <Cake x={dx} y={0} w={w} top={i === layers.length - 1} />
          </g>
        ))}
      </g>
    </svg>
  );
}

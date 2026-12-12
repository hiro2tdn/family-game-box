import { useId, useMemo, useRef, useState } from "react";
import { useTilt } from "../../platform/sensor";
import { TimeBar, useFrame, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { FruitArt } from "./art";
import {
  cupOf,
  drinkName,
  EMPTY,
  FOAM_TAU,
  heightOf,
  JUICES,
  KIND_NAMES,
  KIND_TIPS,
  OVERFLOW,
  overflowed,
  ratingOf,
  scoreOf,
  SIZE_NAMES,
  stepPour,
  TAPER,
  TIME,
  type Pour,
} from "./rules";
import "./style.css";

/** コップ（絵の中）：大きさごとの口の幅。高さはどれも同じ */
const CUP_W = [72, 98, 124];
const CX = 174;
const BOTTOM = 232;
const HEIGHT = 122;
const TABLE = 240;
/** ピッチャーの注ぎ口（ここを軸に傾く） */
const SPOUT = { x: 116, y: 54 };
/** 泡・つぶの位置（絵だけ。どの回も同じでよい） */
const BUBBLES = Array.from({ length: 9 }, (_, i) => ({ x: ((i * 37) % 100) / 100, speed: 14 + ((i * 53) % 17), r: 1.2 + (i % 3) * 0.6, off: i * 23 }));
/** 終わってから、泡がおさまるのを見せる時間（秒） */
const SETTLE = 1.4;

export function Play({ seed, round, onDone }: ChallengePlayProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const cup = useMemo(() => cupOf(seed, round), [seed, round]);
  const juice = JUICES[cup.juice];
  const tilt = useTilt({ degPerPx: 0.3 });
  const sim = useRef({ t: 0, after: 0, p: EMPTY as Pour, over: false });
  const [view, setView] = useState({ t: 0, p: EMPTY, gamma: 0 });
  const [result, setResult] = useState<{ score: number; spilled: boolean } | null>(null);
  const [settled, setSettled] = useState(false);

  const finish = () => {
    const s = sim.current;
    if (s.over) return;
    s.over = true;
    const score = scoreOf(cup, s.p);
    setResult({ score, spilled: overflowed(cup, s.p) });
    setTimeout(() => onDone(score), SETTLE * 1000);
  };

  useFrame((dt) => {
    const s = sim.current;
    if (s.over) {
      // 流れは止めて、泡だけおさまっていく（あふれたときはそのまま）
      s.after += dt;
      if (s.after >= SETTLE) setSettled(true);
      if (overflowed(cup, s.p)) return;
      s.p = { ...s.p, flow: 0, foam: s.p.foam * Math.exp(-dt / FOAM_TAU) };
      setView((v) => ({ ...v, p: s.p, gamma: 0 }));
      return;
    }
    s.t += dt;
    const gamma = tilt.read().gamma;
    s.p = stepPour(cup, s.p, gamma, dt);
    setView({ t: s.t, p: s.p, gamma });
    if (overflowed(cup, s.p) || s.t >= TIME) finish();
  }, !settled);

  // コップの形：口の幅 top、底の幅 bottom
  const top = CUP_W[cup.size] * (cup.kind === 1 ? 1.12 : 1);
  const bottom = cup.kind === 1 ? top * TAPER : top;
  const halfAt = (h: number) => (bottom + (top - bottom) * Math.max(0, Math.min(1, h / 100))) / 2;
  const yAt = (h: number) => BOTTOM - (h / 100) * HEIGHT;
  const inner = `M${CX - bottom / 2} ${BOTTOM} L${CX - top / 2} ${BOTTOM - HEIGHT} L${CX + top / 2} ${BOTTOM - HEIGHT} L${CX + bottom / 2} ${BOTTOM} Z`;

  const p = view.p;
  const level = Math.min(100, heightOf(cup, p.volume));
  const foamTop = Math.min(104, level + p.foam);
  const spilled = overflowed(cup, p);
  const surfY = yAt(level);
  const topY = yAt(foamTop);
  const lineY = yAt(cup.target);
  // 水面のゆれ：注いでいる間は大きく
  const amp = 0.8 + p.flow * 2.4;
  /** 水面の線（左から右へ） */
  const surface = (y: number, phase: number) => {
    const pts: string[] = [];
    for (let x = CX - top / 2 - 6; x <= CX + top / 2 + 6; x += 6) pts.push(`${x.toFixed(1)} ${(y + amp * Math.sin(x * 0.22 + phase)).toFixed(1)}`);
    return pts;
  };
  /** 水面から下を塗る形 */
  const body = (y: number, phase: number) => {
    const pts = surface(y, phase);
    return `M${pts[0].split(" ")[0]} ${BOTTOM + 4} L${pts.join(" L")} L${pts[pts.length - 1].split(" ")[0]} ${BOTTOM + 4} Z`;
  };
  // 流れの落ちるところ（コップの左寄り）
  const landX = CX - halfAt(foamTop) * 0.45;
  const sw = 2 + p.flow * 7;
  const wob = Math.sin(view.t * 22) * 1.2;
  // ピッチャーの傾き（絵）：右の端を下げた分だけ、右へ傾ける。中身は注いだ分だけ減る
  const lean = Math.max(-6, Math.min(52, view.gamma * 1.5));
  const left = Math.max(0.16, 1 - p.volume * 0.0068);
  const pitcherSurf = 128 - 62 * left;
  const rating = result && (result.spilled ? "あふれた！" : ratingOf(result.score));
  const good = result !== null && !result.spilled && result.score < 3;

  return (
    <>
      <TimeBar left={TIME - view.t} total={TIME} />
      <p className="kit-sub">
        {SIZE_NAMES[cup.size]}
        {KIND_NAMES[cup.kind]}に{drinkName(cup)}
      </p>
      <div className="jc-stage" {...tilt.drag}>
        <svg viewBox="0 0 260 250" aria-label={`${SIZE_NAMES[cup.size]}${KIND_NAMES[cup.kind]}。線は${cup.target}％`}>
          <defs>
            <pattern id={`${uid}tile`} width="26" height="26" patternUnits="userSpaceOnUse">
              <rect width="26" height="26" fill="#fdf6e8" />
              <path d="M26 0 V26 H0" fill="none" stroke="#efe2c8" strokeWidth="1.5" />
            </pattern>
            <linearGradient id={`${uid}liq`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor={juice.light} />
              <stop offset="0.4" stopColor={juice.color} />
              <stop offset="1" stopColor={juice.color} />
            </linearGradient>
            <clipPath id={`${uid}cup`}>
              <path d={inner} />
            </clipPath>
            <clipPath id={`${uid}pit`}>
              <path d={PITCHER} />
            </clipPath>
          </defs>

          {/* 台所の壁とテーブル */}
          <rect width="260" height={TABLE} fill={`url(#${uid}tile)`} />
          <rect y={TABLE} width="260" height={250 - TABLE} fill="#c98d55" />
          <line x1="0" x2="260" y1={TABLE} y2={TABLE} stroke="#9c6534" strokeWidth="2.5" />
          {spilled && <ellipse cx={CX} cy={TABLE + 2} rx={top / 2 + 30} ry="5" fill={juice.color} opacity="0.9" />}

          {/* コップ：うしろのガラス */}
          <path d={inner} fill="#e6f4ff" opacity="0.55" />

          {/* 中身：ジュース・泡・つぶ */}
          <g clipPath={`url(#${uid}cup)`}>
            {cup.kind === 2 && p.foam > 0.3 && (
              <>
                <path d={body(topY, view.t * 5 + 1)} fill="#fffdf4" />
                {BUBBLES.map((b, i) => (
                  <circle key={i} cx={CX - top / 2 + 6 + b.x * (top - 12)} cy={topY + 1} r={2 + b.r} fill="#fffdf4" />
                ))}
              </>
            )}
            {p.volume > 0 && <path d={body(surfY, view.t * 7)} fill={`url(#${uid}liq)`} />}
            {p.volume > 0 && <path d={`M${surface(surfY, view.t * 7).join(" L")}`} fill="none" stroke={juice.light} strokeWidth="2.5" />}
            {cup.kind === 2 &&
              BOTTOM - surfY > 8 &&
              BUBBLES.map((b, i) => {
                const span = BOTTOM - surfY - 4;
                const y = BOTTOM - 3 - ((view.t * b.speed + b.off) % span);
                return <circle key={i} cx={CX - halfAt(0) + 5 + b.x * (halfAt(0) * 2 - 10)} cy={y} r={b.r} fill="none" stroke="#fff" strokeWidth="1" opacity="0.85" />;
              })}
          </g>

          {/* 線（ここまで注ぐ） */}
          <line x1={CX - halfAt(cup.target) - 4} x2={CX + halfAt(cup.target) + 4} y1={lineY} y2={lineY} stroke="var(--alert)" strokeWidth="2.5" strokeDasharray="6 4" />
          <path d={`M${CX - halfAt(cup.target) - 12} ${lineY - 5} l8 5 l-8 5 z`} fill="var(--alert)" />
          <path d={`M${CX + halfAt(cup.target) + 12} ${lineY - 5} l-8 5 l8 5 z`} fill="var(--alert)" />

          {/* 流れとしぶき */}
          {p.flow > 0 && (
            <>
              <path
                d={`M${SPOUT.x} ${SPOUT.y} Q ${SPOUT.x + 16 + p.flow * 18 + wob} ${SPOUT.y + 2} ${landX} ${topY}`}
                stroke={juice.color}
                strokeWidth={sw}
                fill="none"
                strokeLinecap="round"
              />
              <path
                d={`M${SPOUT.x + 1} ${SPOUT.y} Q ${SPOUT.x + 14 + p.flow * 18 + wob} ${SPOUT.y + 2} ${landX - sw * 0.2} ${topY}`}
                stroke={juice.light}
                strokeWidth={sw * 0.3}
                fill="none"
                strokeLinecap="round"
                opacity="0.8"
              />
              {p.flow > 0.12 &&
                [0, 1, 2, 3, 4].map((i) => {
                  const ph = (view.t * 2.6 + i / 5) % 1;
                  const dir = i % 2 ? 1 : -1;
                  return (
                    <circle
                      key={i}
                      cx={landX + dir * (3 + i * 1.6) * ph * (1 + p.flow)}
                      cy={topY - Math.sin(ph * Math.PI) * (5 + p.flow * 9)}
                      r={1.2 + p.flow * 1.3}
                      fill={juice.color}
                    />
                  );
                })}
            </>
          )}

          {/* コップ：前のガラス（ふち・光・底） */}
          <rect x={CX - bottom / 2 - 3} y={BOTTOM} width={bottom + 6} height={TABLE - BOTTOM} rx="2" fill="#d8ecfb" stroke="var(--ink)" strokeWidth="3" />
          <path
            d={`M${CX - top / 2} ${BOTTOM - HEIGHT - 3} L${CX - bottom / 2} ${BOTTOM} M${CX + bottom / 2} ${BOTTOM} L${CX + top / 2} ${BOTTOM - HEIGHT - 3}`}
            stroke="var(--ink)"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d={`M${CX - halfAt(84) + 7} ${yAt(84)} L${CX - halfAt(18) + 7} ${yAt(18)}`}
            stroke="#fff"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.7"
          />
          {spilled && (
            <path
              d={`M${CX - top / 2 - 1} ${BOTTOM - HEIGHT - 2} L${CX - bottom / 2 - 4} ${TABLE} M${CX + top / 2 + 1} ${BOTTOM - HEIGHT - 2} L${CX + bottom / 2 + 4} ${TABLE}`}
              stroke={juice.color}
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
          )}

          {/* ピッチャー（左上。注ぎ口を軸に傾く。中のジュースはいつも水平） */}
          <g transform={`rotate(${lean} ${SPOUT.x} ${SPOUT.y})`}>
            <path d="M66 74 C44 72 44 116 66 114" stroke="var(--ink)" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path d={PITCHER} fill="#eef7ff" />
            <g clipPath={`url(#${uid}pit)`}>
              <rect x="0" y={pitcherSurf} width="200" height="200" fill={juice.color} transform={`rotate(${-lean} 86 ${pitcherSurf})`} />
              <rect x="0" y={pitcherSurf} width="200" height="3" fill={juice.light} transform={`rotate(${-lean} 86 ${pitcherSurf})`} />
            </g>
            <path d="M73 70 L73 120" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
            <path d={PITCHER} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="90" cy="100" r="12" fill="#fff" stroke="var(--ink)" strokeWidth="2" />
            <FruitArt kind={cup.juice} x={90} y={100} />
          </g>

          {/* 結果のはんこ */}
          {rating && (
            <g className="jc-stamp" transform="translate(198 38) rotate(-8)">
              <rect x="-44" y="-17" width="88" height="34" rx="9" fill="#fff" stroke={good ? "#1f8a50" : "var(--alert)"} strokeWidth="3" />
              <text y="7" textAnchor="middle" fontSize="18" fontWeight="bold" fill={good ? "#1f8a50" : "var(--alert)"}>
                {rating}
              </text>
            </g>
          )}
        </svg>
      </div>
      <p className="kit-msg">
        {result === null
          ? KIND_TIPS[cup.kind]
          : result.spilled
            ? `あふれた… ${OVERFLOW}点`
            : `線 ${cup.target}％ → ${level.toFixed(1)}％（ずれ ${result.score.toFixed(1)}点）`}
      </p>
      <button type="button" className="kit-btn is-primary is-big jc-done" disabled={result !== null || view.p.volume <= 0} onPointerDown={finish}>
        できた！
      </button>
    </>
  );
}

/** ピッチャーの形（注ぎ口は SPOUT） */
const PITCHER = "M66 62 L104 62 Q110 58 116 54 Q113 63 106 68 L105 122 Q104 130 96 130 L75 130 Q67 130 67 122 Z";

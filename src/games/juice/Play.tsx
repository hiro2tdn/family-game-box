import { useId, useMemo, useRef, useState } from "react";
import { useTilt } from "../../platform/sensor";
import { TimeBar, useFrame, type ChallengePlayProps, type ChallengeShotProps } from "../../platform/ui/ChallengeBoard";
import { FruitArt } from "./art";
import {
  CUPS,
  cupsOf,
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
  type Cup,
  type Pour,
} from "./rules";
import "./style.css";

/** コップ（絵の中）：大きさごとの口の幅。高さはどれも同じ */
const CUP_W = [62, 80, 98];
/** 注いでいるコップの真ん中 */
const CX = 174;
const BOTTOM = 232;
const HEIGHT = 110;
const TABLE = 240;
/** ピッチャーの注ぎ口（ここを軸に傾く） */
const SPOUT = { x: 116, y: 54 };
/** 泡・つぶの位置（絵だけ。どの杯も同じでよい） */
const BUBBLES = Array.from({ length: 9 }, (_, i) => ({ x: ((i * 37) % 100) / 100, speed: 14 + ((i * 53) % 17), r: 1.2 + (i % 3) * 0.6, off: i * 23 }));
/** コップが入れ替わる時間（秒。この間は時間が止まる） */
const SLIDE = 0.7;
/** 3杯終わってから、結果を送るまで（秒） */
const SETTLE = 1.6;

/**
 * 注ぐ：右へ傾けている／止める：「できた！」のあと、出ているジュースが入りきるまで／
 * 入れ替え：終わった杯が右へ出て、次の杯が左から来る／終わり：3杯終わった（または時間切れ）
 */
type Phase = "pour" | "stop" | "slide" | "end";

interface Sim {
  t: number;
  idx: number;
  p: Pour;
  phase: Phase;
  phaseT: number;
  /** 終わった杯の点・あふれたか・入った量 */
  scores: number[];
  spilled: boolean[];
  done: Pour[];
  /** これまでに注いだ量（ピッチャーの中身の絵） */
  poured: number;
  /** ピッチャーの傾き（絵。度） */
  lean: number;
  after: number;
}

const START: Sim = { t: 0, idx: 0, p: EMPTY, phase: "pour", phaseT: 0, scores: [], spilled: [], done: [], poured: 0, lean: 0, after: 0 };

export function Play({ seed, round, onDone }: ChallengePlayProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const cups = useMemo(() => cupsOf(seed, round), [seed, round]);
  const juice = JUICES[cups[0].juice];
  const tilt = useTilt({ degPerPx: 0.3 });
  const sim = useRef<Sim>({ ...START });
  const [view, setView] = useState<Sim>(START);
  const [settled, setSettled] = useState(false);

  /** 1回の終わり：まだの杯は空のまま数えて、合計を送る */
  const endRound = (s: Sim) => {
    s.phase = "end";
    for (let i = s.scores.length; i < CUPS; i++) {
      s.scores = [...s.scores, scoreOf(cups[i], EMPTY)];
      s.spilled = [...s.spilled, false];
      s.done = [...s.done, EMPTY];
    }
    const total = s.scores.reduce((a, b) => a + b, 0);
    // 結果の絵：杯ごとの [ジュースの高さ（％）, あふれたら 1, 点]
    const shot = cups.map((c, i) => [r1(Math.min(100, heightOf(c, s.done[i].volume))), s.spilled[i] ? 1 : 0, r1(s.scores[i])]);
    setTimeout(() => onDone(total, shot), SETTLE * 1000);
  };
  /** 今の杯を終える（点をつけて、次の杯へ。最後の杯か時間切れなら終わり） */
  const endCup = (s: Sim) => {
    const cup = cups[s.idx];
    s.scores = [...s.scores, scoreOf(cup, s.p)];
    s.spilled = [...s.spilled, overflowed(cup, s.p)];
    s.p = { ...s.p, flow: 0 };
    s.done = [...s.done, s.p];
    s.phaseT = 0;
    if (s.idx + 1 < CUPS && s.t < TIME) s.phase = "slide";
    else endRound(s);
  };

  const press = () => {
    const s = sim.current;
    if (s.phase === "pour" && s.p.volume > 0) s.phase = "stop";
  };

  useFrame((dt) => {
    const s = sim.current;
    const cup = cups[s.idx];
    const ease = Math.min(1, dt / 0.25);
    const settleFoam = () => {
      const last = s.done.length - 1;
      if (!s.spilled[last]) s.done = s.done.map((p, i) => (i === last ? { ...p, foam: p.foam * Math.exp(-dt / FOAM_TAU) } : p));
    };
    if (s.phase === "end") {
      s.after += dt;
      if (s.after >= SETTLE) setSettled(true);
      settleFoam();
      s.lean -= s.lean * ease;
    } else if (s.phase === "slide") {
      s.phaseT += dt;
      s.lean -= s.lean * ease;
      settleFoam();
      if (s.phaseT >= SLIDE) {
        s.idx += 1;
        s.p = EMPTY;
        s.phase = "pour";
      }
    } else {
      s.t = Math.min(TIME, s.t + dt);
      // 「できた！」のあとは傾きを戻したのと同じ：出ているジュースは少しのあいだ流れて入る
      const gamma = s.phase === "pour" ? tilt.read().gamma : 0;
      const before = s.p.volume;
      s.p = stepPour(cup, s.p, gamma, dt);
      s.poured += s.p.volume - before;
      s.lean = s.phase === "pour" ? gamma : s.lean - s.lean * ease;
      if (overflowed(cup, s.p) || (s.phase === "stop" && s.p.flow === 0)) endCup(s);
      else if (s.t >= TIME) {
        // 時間切れ：注いでいる杯はそのときの量で数える
        s.scores = [...s.scores, scoreOf(cup, s.p)];
        s.spilled = [...s.spilled, false];
        s.p = { ...s.p, flow: 0 };
        s.done = [...s.done, s.p];
        endRound(s);
      }
    }
    setView({ ...s });
  }, !settled);

  const s = view;
  const cur = Math.min(s.idx, CUPS - 1);
  const cup = cups[cur];
  const sliding = s.phase === "slide";
  const k = sliding ? smooth(Math.min(1, s.phaseT / SLIDE)) : 0;
  const total = s.scores.reduce((a, b) => a + b, 0);
  // 見せる杯（入れ替え中は、出ていく杯と入ってくる杯）
  const shown: { i: number; x: number; p: Pour }[] = [];
  if (s.phase === "end") shown.push({ i: s.done.length - 1, x: CX, p: s.done[s.done.length - 1] });
  else if (sliding) {
    shown.push({ i: s.idx, x: CX + k * 160, p: s.done[s.idx] });
    shown.push({ i: s.idx + 1, x: CX - 240 * (1 - k), p: EMPTY });
  } else shown.push({ i: s.idx, x: CX, p: s.p });

  // 流れ：今の杯の左寄りに落ちる
  const g = geom(cup, CX);
  const p = s.p;
  const pouring = (s.phase === "pour" || s.phase === "stop") && p.flow > 0;
  const top = Math.min(100, heightOf(cup, p.volume) + p.foam);
  const topY = g.yAt(top);
  const landX = CX - g.halfAt(top) * 0.45;
  const sw = 2 + p.flow * 7;
  const wob = Math.sin(s.t * 22) * 1.2;
  // ピッチャーの傾き（絵）：右の端を下げた分だけ、右へ傾ける。中身は注いだ分だけ減る
  const lean = Math.max(-6, Math.min(52, s.lean * 1.5));
  const left = Math.max(0.16, 1 - s.poured * 0.0026);
  const pitcherSurf = 128 - 62 * left;

  const last = s.scores.length - 1;
  let msg: string = KIND_TIPS[cup.kind];
  if (s.phase === "end") msg = `合計 ${total.toFixed(1)}点`;
  else if (sliding)
    msg = s.spilled[last]
      ? `${last + 1}杯目 あふれた… ${OVERFLOW}点`
      : `${last + 1}杯目 線 ${cups[last].target}％ → ${heightOf(cups[last], s.done[last].volume).toFixed(1)}％（ずれ ${s.scores[last].toFixed(1)}点）`;

  return (
    <>
      <TimeBar left={TIME - s.t} total={TIME} />
      <p className="kit-sub">
        {drinkName(cup)}を{CUPS}杯。{cur + 1}杯目は{SIZE_NAMES[cup.size]}
        {KIND_NAMES[cup.kind]}
      </p>
      <div className="jc-stage" {...tilt.drag}>
        <svg viewBox="0 0 260 250" aria-label={`${cur + 1}杯目の${SIZE_NAMES[cup.size]}${KIND_NAMES[cup.kind]}。線は${cup.target}％`}>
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
            <clipPath id={`${uid}pit`}>
              <path d={PITCHER} />
            </clipPath>
          </defs>

          {/* 台所の壁とテーブル */}
          <rect width="260" height={TABLE} fill={`url(#${uid}tile)`} />
          <rect y={TABLE} width="260" height={250 - TABLE} fill="#c98d55" />
          <line x1="0" x2="260" y1={TABLE} y2={TABLE} stroke="#9c6534" strokeWidth="2.5" />

          {/* 3杯の進み具合（右上）：入った量・線・点 */}
          {cups.map((c, i) => {
            const x = 186 + i * 26;
            const h = i < s.done.length ? Math.min(100, heightOf(c, s.done[i].volume)) : i === s.idx ? Math.min(100, heightOf(c, s.p.volume)) : 0;
            const now = i === s.idx && s.phase !== "end";
            const ty = 12 + 20 * (1 - c.target / 100);
            return (
              <g key={i}>
                <rect x={x - 8} y={12 + 20 * (1 - h / 100)} width="16" height={(20 * h) / 100} fill={juice.color} />
                <line x1={x - 10} x2={x + 10} y1={ty} y2={ty} stroke="var(--alert)" strokeWidth="1.5" />
                <path d={`M${x - 8} 10 V32 H${x + 8} V10`} fill="none" stroke="var(--ink)" strokeWidth={now ? 2.6 : 1.4} strokeLinejoin="round" />
                <text x={x} y="44" textAnchor="middle" fontSize="8.5" fontWeight="bold" fill={s.spilled[i] ? "var(--alert)" : "var(--ink)"}>
                  {i < s.scores.length ? s.scores[i].toFixed(1) : ""}
                </text>
              </g>
            );
          })}

          {/* コップ */}
          {shown.map(({ i, x, p: cp }) => (
            <CupView
              key={i}
              id={`${uid}c${i}`}
              cup={cups[i]}
              x={x}
              p={cp}
              t={s.t}
              color={juice.color}
              light={juice.light}
              fill={`url(#${uid}liq)`}
              rating={i < s.scores.length ? (s.spilled[i] ? "あふれた！" : ratingOf(s.scores[i])) : null}
              good={i < s.scores.length && !s.spilled[i] && s.scores[i] < 3}
            />
          ))}

          {/* 流れとしぶき */}
          {pouring && (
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
                  const ph = (s.t * 2.6 + i / 5) % 1;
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
            <FruitArt kind={cups[0].juice} x={90} y={100} />
          </g>
        </svg>
      </div>
      <p className="kit-msg">{msg}</p>
      <button type="button" className="kit-btn is-primary is-big jc-done" disabled={s.phase !== "pour" || s.p.volume <= 0} onPointerDown={press}>
        できた！
      </button>
    </>
  );
}

/** なめらかに動かす（0→1） */
const smooth = (k: number) => k * k * (3 - 2 * k);

/** コップの形：口の幅 top、底の幅 bottom（真ん中 x） */
function geom(cup: Cup, x: number) {
  const top = CUP_W[cup.size] * (cup.kind === 1 ? 1.12 : 1);
  const bottom = cup.kind === 1 ? top * TAPER : top;
  const halfAt = (h: number) => (bottom + (top - bottom) * Math.max(0, Math.min(1, h / 100))) / 2;
  const yAt = (h: number) => BOTTOM - (h / 100) * HEIGHT;
  const inner = `M${x - bottom / 2} ${BOTTOM} L${x - top / 2} ${BOTTOM - HEIGHT} L${x + top / 2} ${BOTTOM - HEIGHT} L${x + bottom / 2} ${BOTTOM} Z`;
  return { top, bottom, halfAt, yAt, inner };
}

interface CupViewProps {
  id: string;
  cup: Cup;
  /** コップの真ん中 */
  x: number;
  p: Pour;
  t: number;
  color: string;
  light: string;
  fill: string;
  rating: string | null;
  good: boolean;
}

/** コップ1杯（ガラス・中身・線・あふれ・結果のはんこ） */
function CupView({ id, cup, x: cx, p, t, color, light, fill, rating, good }: CupViewProps) {
  const { top, bottom, halfAt, yAt, inner } = geom(cup, cx);
  const level = Math.min(100, heightOf(cup, p.volume));
  const spilled = overflowed(cup, p);
  const surfY = yAt(level);
  const topY = yAt(Math.min(104, level + p.foam));
  const lineY = yAt(cup.target);
  // 水面のゆれ：注いでいる間は大きく
  const amp = 0.8 + p.flow * 2.4;
  /** 水面の線（左から右へ） */
  const surface = (y: number, phase: number) => {
    const pts: string[] = [];
    for (let x = cx - top / 2 - 6; x <= cx + top / 2 + 6; x += 6) pts.push(`${x.toFixed(1)} ${(y + amp * Math.sin(x * 0.22 + phase)).toFixed(1)}`);
    return pts;
  };
  /** 水面から下を塗る形 */
  const body = (y: number, phase: number) => {
    const pts = surface(y, phase);
    return `M${pts[0].split(" ")[0]} ${BOTTOM + 4} L${pts.join(" L")} L${pts[pts.length - 1].split(" ")[0]} ${BOTTOM + 4} Z`;
  };
  return (
    <g>
      <defs>
        <clipPath id={id}>
          <path d={inner} />
        </clipPath>
      </defs>
      {spilled && <ellipse cx={cx} cy={TABLE + 2} rx={top / 2 + 24} ry="5" fill={color} opacity="0.9" />}
      {/* うしろのガラス */}
      <path d={inner} fill="#e6f4ff" opacity="0.55" />
      {/* 中身：ジュース・泡・つぶ */}
      <g clipPath={`url(#${id})`}>
        {cup.kind === 2 && p.foam > 0.3 && (
          <>
            <path d={body(topY, t * 5 + 1)} fill="#fffdf4" />
            {BUBBLES.map((b, i) => (
              <circle key={i} cx={cx - top / 2 + 6 + b.x * (top - 12)} cy={topY + 1} r={2 + b.r} fill="#fffdf4" />
            ))}
          </>
        )}
        {p.volume > 0 && <path d={body(surfY, t * 7)} fill={fill} />}
        {p.volume > 0 && <path d={`M${surface(surfY, t * 7).join(" L")}`} fill="none" stroke={light} strokeWidth="2.5" />}
        {cup.kind === 2 &&
          BOTTOM - surfY > 8 &&
          BUBBLES.map((b, i) => {
            const span = BOTTOM - surfY - 4;
            const y = BOTTOM - 3 - ((t * b.speed + b.off) % span);
            return <circle key={i} cx={cx - halfAt(0) + 5 + b.x * (halfAt(0) * 2 - 10)} cy={y} r={b.r} fill="none" stroke="#fff" strokeWidth="1" opacity="0.85" />;
          })}
      </g>
      {/* 線（ここまで注ぐ） */}
      <line x1={cx - halfAt(cup.target) - 4} x2={cx + halfAt(cup.target) + 4} y1={lineY} y2={lineY} stroke="var(--alert)" strokeWidth="2.5" strokeDasharray="6 4" />
      <path d={`M${cx - halfAt(cup.target) - 12} ${lineY - 5} l8 5 l-8 5 z`} fill="var(--alert)" />
      <path d={`M${cx + halfAt(cup.target) + 12} ${lineY - 5} l-8 5 l8 5 z`} fill="var(--alert)" />
      {/* 前のガラス（ふち・光・底） */}
      <rect x={cx - bottom / 2 - 3} y={BOTTOM} width={bottom + 6} height={TABLE - BOTTOM} rx="2" fill="#d8ecfb" stroke="var(--ink)" strokeWidth="3" />
      <path
        d={`M${cx - top / 2} ${BOTTOM - HEIGHT - 3} L${cx - bottom / 2} ${BOTTOM} M${cx + bottom / 2} ${BOTTOM} L${cx + top / 2} ${BOTTOM - HEIGHT - 3}`}
        stroke="var(--ink)"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />
      <path d={`M${cx - halfAt(84) + 7} ${yAt(84)} L${cx - halfAt(18) + 7} ${yAt(18)}`} stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.7" />
      {spilled && (
        <path
          d={`M${cx - top / 2 - 1} ${BOTTOM - HEIGHT - 2} L${cx - bottom / 2 - 4} ${TABLE} M${cx + top / 2 + 1} ${BOTTOM - HEIGHT - 2} L${cx + bottom / 2 + 4} ${TABLE}`}
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
      )}
      {/* 結果のはんこ（コップの上） */}
      {rating && (
        <g className="jc-stamp" transform={`translate(${cx} ${BOTTOM - HEIGHT - 22}) rotate(-6)`}>
          <rect x="-40" y="-14" width="80" height="28" rx="8" fill="#fff" stroke={good ? "#1f8a50" : "var(--alert)"} strokeWidth="2.5" />
          <text y="5.5" textAnchor="middle" fontSize="15" fontWeight="bold" fill={good ? "#1f8a50" : "var(--alert)"}>
            {rating}
          </text>
        </g>
      )}
    </g>
  );
}

/** ピッチャーの形（注ぎ口は SPOUT） */
const PITCHER = "M66 62 L104 62 Q110 58 116 54 Q113 63 106 68 L105 122 Q104 130 96 130 L75 130 Q67 130 67 122 Z";

const r1 = (v: number) => Math.round(v * 10) / 10;

/** 結果の絵の杯（[高さ, あふれ, 点]）。ちがう形なら null */
function shotCups(shot: unknown): [number, number, number][] | null {
  if (!Array.isArray(shot) || shot.length !== CUPS) return null;
  const ok = shot.every((c) => Array.isArray(c) && c.length === 3 && c.every((v) => typeof v === "number" && Number.isFinite(v)));
  return ok ? (shot as [number, number, number][]) : null;
}

/** ラウンドの結果の絵：注いだ3杯（赤い線がねらう高さ。下の数字がずれ） */
export function Shot({ shot, seed, round }: ChallengeShotProps) {
  const cups = useMemo(() => cupsOf(seed, round), [seed, round]);
  const juice = JUICES[cups[0].juice];
  const got = shotCups(shot);
  return (
    <svg viewBox="0 0 102 80" aria-label="注いだ3杯">
      {cups.map((c, i) => {
        const x = 17 + i * 34;
        const [h, spilled, score] = got?.[i] ?? [0, 0, NaN];
        const y = (v: number) => 8 + 52 * (1 - v / 100);
        return (
          <g key={i}>
            {spilled ? <rect x={x - 13} y={4} width="26" height="56" fill={juice.light} opacity="0.5" /> : null}
            <rect x={x - 12} y={y(h)} width="24" height={(52 * h) / 100} fill={juice.color} />
            <line x1={x - 15} x2={x + 15} y1={y(c.target)} y2={y(c.target)} stroke="var(--alert)" strokeWidth="1.8" />
            <path d={`M${x - 12} 6 V60 H${x + 12} V6`} fill="none" stroke="var(--ink)" strokeWidth="1.6" strokeLinejoin="round" />
            <text x={x} y="74" textAnchor="middle" fontSize="10" fontWeight="bold" fill={spilled ? "var(--alert)" : "var(--ink)"}>
              {got ? (spilled ? "あふれ" : score.toFixed(1)) : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

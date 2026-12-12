import { useMemo, useRef, useState } from "react";
import { useTilt, type Tilt } from "../../platform/sensor";
import { TimeBar, useFrame, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { GOAL, GRACE, scheduleOf, SPEED, STILL_DEG, TIME, walkOf, WARN } from "./rules";
import "./style.css";

/** センサーの小さなゆれをならす時間（秒） */
const SMOOTH = 0.08;

export function Play({ seed, onDone }: ChallengePlayProps) {
  const looks = useMemo(() => scheduleOf(seed), [seed]);
  const tilt = useTilt({ degPerPx: 0.25 });
  const sim = useRef({
    t: 0,
    pos: 0,
    caughtAt: -10,
    over: false,
    smooth: null as Tilt | null,
    /** 始めの持ち方（センサーの値が届いた最初のコマ） */
    neutral: null as Tilt | null,
    /** ふりむいている間の、止まったときの傾き（まだなら null） */
    freeze: null as Tilt | null,
  });
  const [view, setView] = useState({ t: 0, pos: 0, walk: 0, shake: 0, caughtAt: -10 });

  useFrame((dt) => {
    const s = sim.current;
    if (s.over) return;
    s.t += dt;
    const raw = tilt.read();
    s.smooth = s.smooth ? { beta: s.smooth.beta + (raw.beta - s.smooth.beta) * Math.min(1, dt / SMOOTH), gamma: s.smooth.gamma + (raw.gamma - s.smooth.gamma) * Math.min(1, dt / SMOOTH) } : raw;
    // センサーがあれば始めの持ち方が「まっすぐ」。指で引っぱるときは、はなした状態（0）がまっすぐ
    if (tilt.sensor && !s.neutral) s.neutral = { ...s.smooth };
    const zero = tilt.sensor && s.neutral ? s.neutral : { beta: 0, gamma: 0 };
    const now = s.smooth;
    const walk = walkOf(zero.beta - now.beta);
    const look = looks.find((l) => s.t >= l.from && s.t < l.to);
    let shake = 0;
    if (!look) {
      s.freeze = null;
      s.pos = Math.min(GOAL, s.pos + walk * SPEED * dt);
    } else if (s.t - look.from >= GRACE) {
      if (!s.freeze) {
        // 猶予が終わったときに、前へ傾けたまま（歩いている）ならアウト。そうでなければ、そこから動かない
        if (walk > 0) caught();
        else s.freeze = { ...now };
      }
      if (s.freeze) {
        shake = Math.max(Math.abs(now.beta - s.freeze.beta), Math.abs(now.gamma - s.freeze.gamma)) / STILL_DEG;
        if (shake > 1) caught();
      }
    }
    function caught() {
      s.pos = 0;
      s.caughtAt = s.t;
      s.freeze = null;
    }
    setView({ t: s.t, pos: s.pos, walk: look ? 0 : walk, shake: Math.min(1, shake), caughtAt: s.caughtAt });
    let score: number | null = null;
    if (s.pos >= GOAL) score = GOAL + Math.round((TIME - s.t) * 5);
    else if (s.t >= TIME) score = Math.round(s.pos);
    if (score !== null) {
      s.over = true;
      const v = score;
      setTimeout(() => onDone(v), 1000);
    }
  });

  const t = view.t;
  const looking = looks.some((l) => t >= l.from && t < l.to);
  const warning = !looking && looks.some((l) => t >= l.from - WARN && t < l.from);
  const justCaught = t - view.caughtAt < 1.5;
  return (
    <>
      <TimeBar left={TIME - t} total={TIME} />
      <div className="dr-stage" {...tilt.drag}>
        <svg viewBox="0 0 100 70" aria-hidden>
          <rect width="100" height="70" rx="6" fill="#e9f2d8" />
          {/* おに：後ろ向きは背中、ふりむくと顔 */}
          <g transform="translate(50 6)">
            <circle cx="0" cy="10" r="9" fill={looking ? "#f6c9a0" : "#5b3b22"} stroke="#26324f" strokeWidth="1.5" />
            {looking && (
              <>
                <circle cx="-3.5" cy="9" r="1.6" fill="#26324f" />
                <circle cx="3.5" cy="9" r="1.6" fill="#26324f" />
              </>
            )}
            <rect x="-8" y="18" width="16" height="12" rx="4" fill="#d4463c" stroke="#26324f" strokeWidth="1.5" />
          </g>
          <line x1="10" x2="90" y1="40" y2="40" stroke="#3a9a5c" strokeWidth="1" strokeDasharray="2 2" />
          {/* 自分：下から上へ */}
          <circle cx="50" cy={64 - (view.pos / GOAL) * 24} r="4" fill="#ec9a22" stroke="#26324f" strokeWidth="1.5" />
        </svg>
      </div>
      <p className={"kit-big dr-call" + (looking ? " is-look" : "")}>{looking ? "見てる！" : warning ? "…ころんだ！" : "だるまさんが…"}</p>
      <p className="kit-sub">
        {Math.round(view.pos)} / {GOAL}
        {justCaught ? "　動いた！スタートへ" : ""}
      </p>
      <div className="dr-meter" aria-hidden>
        <small>{looking ? "ゆれ（はみ出たらアウト）" : "進む勢い（前に傾ける）"}</small>
        <div className={"dr-bar" + (looking ? " is-shake" : "")}>
          <span style={{ width: `${(looking ? view.shake : view.walk) * 100}%` }} />
        </div>
      </div>
    </>
  );
}

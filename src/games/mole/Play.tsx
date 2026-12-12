import { useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { HOLES, popsOf, SHOW, TIME } from "./rules";
import "./style.css";

export function Play({ seed, onDone }: ChallengePlayProps) {
  const pops = useMemo(() => popsOf(seed), [seed]);
  const [hit, setHit] = useState<Set<number>>(new Set());
  const score = useRef(0);
  const [shown, setShown] = useState(0);
  const left = useTimeLimit(TIME, () => onDone(score.current));
  const t = TIME - left;
  // 今出ている（あなごとに、出ているものの番号）
  const up = new Map<number, number>();
  pops.forEach((p, i) => {
    if (t >= p.at && t < p.at + SHOW) up.set(p.hole, i);
  });
  const whack = (hole: number) => {
    const i = up.get(hole);
    if (i === undefined || hit.has(i) || left <= 0) return;
    score.current += pops[i].cat ? -1 : 1;
    setShown(score.current);
    setHit(new Set(hit).add(i));
  };
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-big">{shown}<small>点</small></p>
      <div className="ml-field">
        {Array.from({ length: HOLES }, (_, h) => {
          const i = up.get(h);
          const p = i !== undefined ? pops[i] : null;
          const isHit = i !== undefined && hit.has(i);
          return (
            <button key={h} type="button" className="ml-hole" onPointerDown={() => whack(h)} aria-label={p ? (p.cat ? "ねこ" : "もぐら") : "あな"}>
              <svg viewBox="0 0 100 100" aria-hidden>
                {/* 穴：ふちは明るく、奥は暗く（深く見せる） */}
                <ellipse cx="50" cy="77" rx="43" ry="15" fill="#7a5532" />
                <ellipse cx="50" cy="79" rx="38" ry="12" fill="#3a2414" />
                {p && (
                  <g className={"ml-pop" + (isHit ? " is-hit" : "")}>
                    {p.cat ? <Cat /> : <Mole />}
                  </g>
                )}
                <path d="M6 78 a44 15 0 0 0 88 0 v22 h-88z" fill="#8bc46a" />
                <path d="M6 78 a44 15 0 0 0 88 0" fill="none" stroke="#b7e09a" strokeWidth="3" />
              </svg>
            </button>
          );
        })}
      </div>
    </>
  );
}

function Mole() {
  return (
    <>
      <path d="M22 80 V48 a28 28 0 0 1 56 0 V80z" fill="#8a6142" />
      <ellipse cx="50" cy="62" rx="16" ry="12" fill="#d8b48e" />
      <circle cx="40" cy="44" r="4" fill="#222" />
      <circle cx="60" cy="44" r="4" fill="#222" />
      <ellipse cx="50" cy="55" rx="6" ry="4.5" fill="#e77a8e" />
    </>
  );
}

function Cat() {
  return (
    <>
      <path d="M24 80 V46 L28 22 L40 34 H60 L72 22 L76 46 V80z" fill="#f0f0f0" stroke="#bbb" strokeWidth="2" />
      <path d="M28 26 L38 35 L30 38z M72 26 L62 35 L70 38z" fill="#f4a9b8" />
      <path d="M36 48 q4 -5 8 0 M56 48 q4 -5 8 0" stroke="#333" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M46 58 h8 l-4 4z" fill="#e77a8e" />
      <path d="M44 66 q6 4 12 0" stroke="#333" strokeWidth="2" fill="none" />
    </>
  );
}

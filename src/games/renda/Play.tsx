import { useEffect, useMemo, useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { balloonsOf, BALLOONS, KINDS, TIME } from "./rules";
import "./style.css";

/** 割れた・止めたあと、次の風船が出るまでの時間（ミリ秒） */
const PAUSE = 700;
/** 絵の上で一番大きくなる大きさ（青の一番大きい割れる大きさ） */
const BIG = KINDS[2].max;

export function Play({ seed, onDone }: ChallengePlayProps) {
  const balloons = useMemo(() => balloonsOf(seed), [seed]);
  const [index, setIndex] = useState(0);
  const [size, setSize] = useState(0);
  /** 風船ごとの点（割れたら 0、まだなら null） */
  const [results, setResults] = useState<(number | null)[]>(() => Array(BALLOONS).fill(null));
  /** 今の風船：ふくらませ中 / 割れた / 止めた */
  const [state, setState] = useState<"pump" | "pop" | "stop">("pump");
  const [finished, setFinished] = useState(false);
  const sizeRef = useRef(0);
  const resultsRef = useRef(results);
  const total = (r: (number | null)[]) => r.reduce<number>((a, x) => a + (x ?? 0), 0);

  const doneRef = useRef(false);
  const finish = (r: (number | null)[]) => {
    if (doneRef.current) return;
    doneRef.current = true;
    setFinished(true);
    onDone(total(r));
  };
  const left = useTimeLimit(TIME, () => {
    // 時間切れ：ふくらませ中の風船も、そのまま点に
    const r = [...resultsRef.current];
    if (state === "pump" && index < BALLOONS && r[index] === null) r[index] = sizeRef.current;
    resultsRef.current = r;
    setResults(r);
    finish(r);
  }, !finished);
  const over = finished || left <= 0;

  const settle = (score: number, how: "pop" | "stop") => {
    const r = resultsRef.current.map((x, i) => (i === index ? score : x));
    resultsRef.current = r;
    setResults(r);
    setState(how);
  };
  // 割れた・止めたら、少し見せてから次の風船へ（5個目なら終わり）
  useEffect(() => {
    if (state === "pump" || over) return;
    const t = setTimeout(() => {
      if (index + 1 >= BALLOONS) {
        finish(resultsRef.current);
        return;
      }
      sizeRef.current = 0;
      setSize(0);
      setIndex(index + 1);
      setState("pump");
    }, PAUSE);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 時計で毎回描き直されても、待ち時間を数え直さない
  }, [state, index, over]);

  const balloon = balloons[Math.min(index, BALLOONS - 1)];
  const kind = KINDS[balloon.kind];
  const canPump = !over && state === "pump";
  const pump = () => {
    if (!canPump) return;
    sizeRef.current++;
    setSize(sizeRef.current);
    if (sizeRef.current >= balloon.limit) settle(0, "pop");
  };
  // 絵の大きさ：0 で小さく、BIG で枠いっぱい
  const scale = 0.25 + 0.75 * Math.min(1, size / BIG);
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <div className="bl-slots" aria-label="風船ごとの点">
        {results.map((r, i) => (
          <span key={i} className={"bl-slot" + (i === index && !over ? " is-now" : "") + (r === 0 ? " is-pop" : "")}>
            {r === null ? (i === index && !over ? kind.name : "") : r === 0 ? "×" : r}
          </span>
        ))}
        <span className="bl-total">
          {total(results)}
          <small>点</small>
        </span>
      </div>
      <div className="bl-stage" aria-live="off">
        <svg viewBox="0 0 200 200" aria-label={`${kind.name}の風船 大きさ${size}`}>
          {state === "pop" ? (
            <g transform="translate(100 92)" fill={kind.fill}>
              {Array.from({ length: 8 }, (_, i) => (
                <path key={i} d="M0 -10 L6 -46 L-6 -46 Z" transform={`rotate(${i * 45})`} />
              ))}
              <text y="8" textAnchor="middle" fontSize="26" fontWeight="bold" fill="var(--alert)">
                パン！
              </text>
            </g>
          ) : (
            <g transform={`translate(100 180) scale(${scale}) translate(-100 -180)`}>
              <path d="M100 180 q-6 10 0 18" stroke="#666" strokeWidth="2" fill="none" />
              <path d="M94 180 h12 l-6 -8 z" fill={kind.dark} />
              <ellipse cx="100" cy="98" rx="66" ry="76" fill={kind.fill} stroke={kind.dark} strokeWidth="3" />
              <ellipse cx="76" cy="66" rx="12" ry="20" fill="#fff" opacity="0.45" transform="rotate(-25 76 66)" />
            </g>
          )}
        </svg>
        <p className="bl-size">
          {state === "pop" ? "0点" : state === "stop" ? `${size}点 ゲット！` : `大きさ ${size}`}
        </p>
      </div>
      <div className="bl-buttons">
        <button
          type="button"
          className="kit-btn bl-stop"
          disabled={!canPump || size === 0}
          onPointerDown={(e) => {
            e.preventDefault();
            if (canPump && size > 0) settle(size, "stop");
          }}
        >
          ストップ
        </button>
        <button
          type="button"
          className="bl-pump"
          disabled={!canPump}
          onPointerDown={(e) => {
            e.preventDefault();
            pump();
          }}
        >
          ふくらます
        </button>
      </div>
    </>
  );
}

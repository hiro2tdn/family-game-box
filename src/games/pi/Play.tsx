import { useEffect, useRef, useState } from "react";
import { TimeBar, useClock, type ChallengePlayProps, type ChallengeShotProps } from "../../platform/ui/ChallengeBoard";
import { BLOCK, blockOf, STEPS } from "./digits";
import { choiceOf, LIMIT } from "./rules";
import "./style.css";

/** 当たったあと、次の問題までの時間 */
const NEXT_MS = 450;
/** まちがえたあと、正しい数字を見せる時間 */
const MISS_MS = 3000;
/** 一度に見せる行（1行は10桁） */
const ROWS = 3;

/** 選んだもの（-1 は時間切れ、null はまだ） */
type Pick = 0 | 1 | -1 | null;

export function Play({ seed, onDone }: ChallengePlayProps) {
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState<Pick>(null);
  const { options, answer } = choiceOf(seed, step);
  const hit = pick === answer;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (pick === null) return;
    const id = window.setTimeout(
      () => {
        if (!hit) done.current(step * BLOCK, { step, pick: pick === -1 ? null : options[pick] });
        else if (step + 1 >= STEPS) done.current(STEPS * BLOCK, { step: STEPS, pick: null });
        else {
          setStep(step + 1);
          setPick(null);
        }
      },
      hit ? NEXT_MS : MISS_MS,
    );
    return () => window.clearTimeout(id);
    // options は seed と step で決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick, hit, step, seed]);

  return (
    <>
      <p className="kit-lead pi-count">
        小数点以下 <strong>{(step + (hit ? 1 : 0)) * BLOCK}</strong> 桁
      </p>
      <Trail step={step} state={pick === null ? "ask" : hit ? "hit" : "miss"} />
      <Timer key={step} running={pick === null} onEnd={() => setPick(-1)} />
      <div className="pi-choices">
        {options.map((o, i) => (
          <button
            key={i}
            type="button"
            className={"kit-btn pi-choice" + (pick === null ? "" : i === answer ? " is-right" : i === pick ? " is-wrong" : "")}
            disabled={pick !== null}
            onClick={() => setPick(i as 0 | 1)}
          >
            {o}
          </button>
        ))}
      </div>
      <p className="kit-msg" aria-live="polite">
        {pick === null ? "続きはどっち？" : hit ? "正解！" : `${pick === -1 ? "時間切れ" : "残念"}… 正しいのは ${blockOf(step)}`}
      </p>
    </>
  );
}

/** 1問の残り時間（問題ごとに付け直す） */
function Timer({ running, onEnd }: { running: boolean; onEnd: () => void }) {
  const t = useClock(running);
  useEffect(() => {
    if (running && t >= LIMIT) onEnd();
  });
  return <TimeBar left={LIMIT - t} total={LIMIT} />;
}

/** ここまでの数字（10桁で1行。今の行が一番下になるように、3行だけ見せる）。今の5桁は、答えるまで「?」 */
function Trail({ step, state }: { step: number; state: "ask" | "hit" | "miss" }) {
  const first = Math.max(0, Math.floor(step / 2) - (ROWS - 1));
  return (
    <div className="pi-trail">
      {Array.from({ length: ROWS }, (_, r) => first + r).map((row) => (
        <div key={row} className="pi-row">
          <span className="pi-head">{row === 0 ? "3." : ""}</span>
          {[row * 2, row * 2 + 1].map((b) => (
            <span key={b} className={"pi-block" + (b === step ? ` is-${state}` : "")}>
              {b < step || (b === step && state !== "ask") ? blockOf(b) : b === step ? "?????" : ""}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** ラウンドの結果の絵：まちがえた所の正しい5桁と、選んだ5桁 */
export function Shot({ shot }: ChallengeShotProps) {
  const s = shot as { step?: unknown; pick?: unknown } | null;
  const step = s && typeof s.step === "number" && Number.isInteger(s.step) && s.step >= 0 && s.step <= STEPS ? s.step : null;
  if (step === null) return <svg viewBox="0 0 100 70" aria-label="記録なし" />;
  if (step === STEPS) {
    return (
      <svg viewBox="0 0 100 70" aria-label="全部正解">
        <text x="50" y="42" textAnchor="middle" fontSize="18" fontWeight="800" fill="#2b7d49" fontFamily="var(--display)">全部正解！</text>
      </svg>
    );
  }
  const picked = typeof s!.pick === "string" ? s!.pick.slice(0, BLOCK) : null;
  return (
    <svg viewBox="0 0 100 70" aria-label={`正しいのは${blockOf(step)}`}>
      <text x="50" y="13" textAnchor="middle" fontSize="11" fill="#5b6787">正しい続き</text>
      <text x="50" y="36" textAnchor="middle" fontSize="23" fontWeight="800" fill="#2b7d49" fontFamily="var(--display)">{blockOf(step)}</text>
      <text x="50" y="59" textAnchor="middle" fontSize="13" fontWeight="700" fill="#d4463c" fontFamily="var(--display)">{picked === null ? "時間切れ" : `✕ ${picked}`}</text>
    </svg>
  );
}

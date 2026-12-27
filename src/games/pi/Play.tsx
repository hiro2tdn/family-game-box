import { useEffect, useRef, useState } from "react";
import type { ChallengePlayProps, ChallengeShotProps } from "../../platform/ui/ChallengeBoard";
import { blockOf, DIGITS, HALF } from "./digits";
import { choiceOf, DIFFER, SIZE } from "./pick";
import "./style.css";

/** まちがえたあと、正しい数字を見せる時間 */
const MISS_MS = 3000;
/** 一度に見せる行（1行は10桁） */
const ROWS = 3;

/** 選んだもの（null はまだ。当たったらすぐ次の問題に進むので、残るのはまちがえたときと、最後の問題のあとだけ） */
type Pick = 0 | 1 | null;

/** 読みやすいように5桁ずつに分ける */
const halves = (digits: string): string[] => digits.match(/.{1,5}/g) ?? [];

export function Play({ seed, settings, onDone, onProgress }: ChallengePlayProps) {
  const size = settings?.size ?? SIZE;
  const differ = settings?.differ ?? DIFFER;
  const steps = DIGITS / size;
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState<Pick>(null);
  const { options, answer } = choiceOf(seed, step, size, differ);
  const hit = pick === answer;
  const done = useRef(onDone);
  done.current = onDone;

  // どこまで進んだかを、みんなの札に出す
  const reach = (step + (hit ? 1 : 0)) * size;
  useEffect(() => onProgress(reach), [onProgress, reach]);

  /** 選ぶ：当たったら、間をあけずに次の問題へ */
  const choose = (i: 0 | 1) => {
    if (i === answer && step + 1 < steps) setStep(step + 1);
    else setPick(i);
  };

  // 終わり：まちがえたら、正しい数字を少し見せてから点を送る（全部当たったら、すぐ送る）
  useEffect(() => {
    if (pick === null) return;
    const id = window.setTimeout(
      () => (hit ? done.current(DIGITS, { right: "", pick: "" }) : done.current(step * size, { right: blockOf(step, size), pick: options[pick] })),
      hit ? 0 : MISS_MS,
    );
    return () => window.clearTimeout(id);
    // options は seed・step・size・differ で決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick, hit, step, seed, size, differ]);

  return (
    <>
      <p className="kit-lead pi-count">
        小数点以下 <strong>{reach}</strong> 桁
      </p>
      <Trail step={step} size={size} state={pick === null ? "ask" : hit ? "hit" : "miss"} />
      <div className="pi-choices">
        {options.map((o, i) => (
          <button
            key={i}
            type="button"
            className={"kit-btn pi-choice" + (pick === null ? "" : i === answer ? " is-right" : i === pick ? " is-wrong" : "")}
            disabled={pick !== null}
            onClick={() => choose(i as 0 | 1)}
          >
            {halves(o).map((h, k) => (
              <span key={k}>{h}</span>
            ))}
          </button>
        ))}
      </div>
      <p className="kit-msg" aria-live="polite">
        {pick === null ? `続きはどっち？（${differ}桁違い）` : hit ? "正解！" : `残念… 正しいのは ${halves(blockOf(step, size)).join(" ")}`}
      </p>
    </>
  );
}

/** ここまでの数字（10桁で1行。今の行が一番下になるように、3行だけ見せる）。今の問題の桁は、答えるまで「?」 */
function Trail({ step, size, state }: { step: number; size: number; state: "ask" | "hit" | "miss" }) {
  /** 1問が何マス（5桁）か */
  const cells = size / HALF;
  const first = Math.max(0, Math.floor((step * cells) / 2) - (ROWS - 1));
  return (
    <div className="pi-trail">
      {Array.from({ length: ROWS }, (_, r) => first + r).map((row) => (
        <div key={row} className="pi-row">
          <span className="pi-head">{row === 0 ? "3." : ""}</span>
          {[row * 2, row * 2 + 1].map((c) => {
            const at = Math.floor(c / cells);
            return (
              <span key={c} className={"pi-block" + (at === step ? ` is-${state}` : at === step - 1 && state === "ask" ? " is-new" : "")}>
                {at < step || (at === step && state !== "ask") ? blockOf(c, HALF) : at === step ? "?????" : ""}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** 結果の絵：まちがえた所の正しい数字と、選んだ数字 */
export function Shot({ shot }: ChallengeShotProps) {
  const s = shot as { right?: unknown; pick?: unknown } | null;
  if (typeof s?.right !== "string" || typeof s.pick !== "string") return <svg viewBox="0 0 100 70" aria-label="記録なし" />;
  if (s.right === "") {
    return (
      <svg viewBox="0 0 100 70" aria-label="全部正解">
        <text x="50" y="42" textAnchor="middle" fontSize="18" fontWeight="800" fill="#2b7d49" fontFamily="var(--display)">全部正解！</text>
      </svg>
    );
  }
  const long = s.right.length > HALF;
  const show = (d: string) => halves(d.slice(0, 10)).join(" ");
  return (
    <svg viewBox="0 0 100 70" aria-label={`正しいのは${show(s.right)}`}>
      <text x="50" y="13" textAnchor="middle" fontSize="11" fill="#5b6787">正しい続き</text>
      <text x="50" y="36" textAnchor="middle" fontSize={long ? 14 : 23} fontWeight="800" fill="#2b7d49" fontFamily="var(--display)">{show(s.right)}</text>
      <text x="50" y="59" textAnchor="middle" fontSize={long ? 11.5 : 13} fontWeight="700" fill="#d4463c" fontFamily="var(--display)">{`✕ ${show(s.pick)}`}</text>
    </svg>
  );
}

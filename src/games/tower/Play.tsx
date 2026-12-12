import { useEffect, useRef, useState } from "react";
import { useClock, type ChallengePlayProps, type ChallengeShotProps } from "../../platform/ui/ChallengeBoard";
import { MAX_FLOORS, speedOf, START_W } from "./rules";

const W = 100;
const BH = 6;
const COLORS = ["#d4463c", "#ec9a22", "#f2c230", "#3a9a5c", "#3f7fc8", "#8a5cc8"];

export function Play({ onDone }: ChallengePlayProps) {
  const [stack, setStack] = useState<{ x: number; w: number }[]>([{ x: (W - START_W) / 2, w: START_W }]);
  const [over, setOver] = useState(false);
  const t = useClock(!over);
  const startT = useRef(0);
  const sent = useRef(false);
  const top = stack[stack.length - 1];
  const floor = stack.length - 1;
  // 動くつみき：左右を行ったり来たり
  const span = W - top.w;
  const d = ((t - startT.current) * speedOf(floor)) % (span * 2);
  const x = d < span ? d : span * 2 - d;
  const finish = (n: number) => {
    if (sent.current) return;
    sent.current = true;
    setOver(true);
    // 結果の絵：積んだつみき（[左, 幅]。小数1けた）
    const shot = stack.map((b) => [r1(b.x), r1(b.w)]);
    setTimeout(() => onDone(n, shot), 1000);
  };
  useEffect(() => {
    if (floor >= MAX_FLOORS) finish(MAX_FLOORS);
  });
  const drop = () => {
    if (over) return;
    const left = Math.max(x, top.x);
    const right = Math.min(x + top.w, top.x + top.w);
    if (right - left < 1) return finish(floor);
    setStack([...stack, { x: left, w: right - left }]);
    startT.current = t;
  };
  // 高くなったら下を見せない（上の12段だけ）
  const view = stack.slice(-12);
  const base = stack.length - view.length;
  const H = 100;
  return (
    <>
      <p className="kit-big">
        {floor}
        <small style={{ fontSize: "1rem" }}>だん</small>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "min(92cqw, 60cqh)", background: "#dcedf8", borderRadius: 12, touchAction: "manipulation" }} onPointerDown={drop} role="button" aria-label="落とす">
        <rect y={H - 4} width={W} height="4" fill="#8bc46a" />
        {view.map((b, k) => (
          <g key={base + k}>
            <rect x={b.x} y={H - 4 - (k + 1) * BH} width={b.w} height={BH - 0.6} rx="1" fill={COLORS[(base + k) % COLORS.length]} stroke="#26324f" strokeWidth="0.4" />
            <rect x={b.x} y={H - 4 - (k + 1) * BH} width={b.w} height={BH - 0.6} rx="1" fill="url(#g-block)" />
          </g>
        ))}
        {!over && (
          <g>
            <rect x={x} y={H - 4 - (view.length + 1) * BH - 4} width={top.w} height={BH - 0.6} rx="1" fill={COLORS[stack.length % COLORS.length]} stroke="#26324f" strokeWidth="0.4" />
            <rect x={x} y={H - 4 - (view.length + 1) * BH - 4} width={top.w} height={BH - 0.6} rx="1" fill="url(#g-block)" />
          </g>
        )}
        {over && <text x={W / 2} y="20" textAnchor="middle" fontSize="8" fontWeight="700" fill="#d4463c">おしまい！</text>}
      </svg>
      <button type="button" className="kit-btn is-primary is-big" onPointerDown={drop} disabled={over}>
        落とす
      </button>
    </>
  );
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** 積んだつみき（[左, 幅] の並び）。ちがう形なら空 */
function stackOf(shot: unknown): [number, number][] {
  if (!Array.isArray(shot)) return [];
  return shot.filter((b): b is [number, number] => Array.isArray(b) && b.length === 2 && b.every((v) => typeof v === "number" && Number.isFinite(v)));
}

/** ラウンドの結果の絵：その人が積んだタワー全体（高さに合わせて縮める） */
export function Shot({ shot }: ChallengeShotProps) {
  const stack = stackOf(shot);
  const floors = Math.max(12, stack.length);
  const H = floors * BH + 4;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" aria-label={`${Math.max(0, stack.length - 1)}段のタワー`}>
      <rect width={W} height={H} fill="#dcedf8" />
      <rect y={H - 4} width={W} height="4" fill="#8bc46a" />
      {stack.map(([x, w], k) => (
        <rect key={k} x={x} y={H - 4 - (k + 1) * BH} width={w} height={BH - 0.6} rx="1" fill={COLORS[k % COLORS.length]} stroke="#26324f" strokeWidth="0.4" />
      ))}
    </svg>
  );
}

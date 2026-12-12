/** 目の位置（3×3 のどこに点を打つか。0〜8） */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/**
 * サイコロの絵（どのゲームからも使う）。value が 0 ならまだふっていない（「？」）。
 * rolling で少しゆれる。held なら色を変える（取っておくサイコロ）
 */
export function Die({ value, size = 48, held, rolling, label }: { value: number; size?: number; held?: boolean; rolling?: boolean; label?: string }) {
  return (
    <svg
      className={"die" + (held ? " is-held" : "") + (rolling ? " is-rolling" : "")}
      width={size}
      height={size}
      viewBox="0 0 60 60"
      role="img"
      aria-label={label ?? (value ? `サイコロ ${value}` : "サイコロ")}
    >
      {/* 下の厚み（立体に見せる）と、上の面 */}
      <rect x="3" y="7" width="54" height="51" rx="12" className="die-side" />
      <rect x="3" y="2" width="54" height="51" rx="12" className="die-face" />
      <rect x="3" y="2" width="54" height="51" rx="12" fill="url(#g-block)" className="die-light" />
      {value ? (
        (PIPS[value] ?? []).map((p) => (
          <circle key={p} cx={15 + (p % 3) * 15} cy={12.5 + Math.floor(p / 3) * 15} r={value === 1 ? 7 : 5.5} className={"die-pip" + (value === 1 ? " is-one" : "")} />
        ))
      ) : (
        <text x="30" y="28.5" textAnchor="middle" dominantBaseline="central" className="die-q">？</text>
      )}
    </svg>
  );
}

import { trapOf, type Card } from "./rules";

const INK = "#26324f";

/** わなの絵（0 落石・1 ヘビ・2 火の玉・3 クモ・4 鉄砲水） */
function Trap({ k }: { k: number }) {
  switch (k) {
    case 0:
      return (
        <>
          <path d="M8 30 L12 20 L20 17 L27 21 L30 30 Z" fill="#9aa0a8" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M14 14 L18 9 L24 11 L23 16 L16 17 Z" fill="#b8bdc4" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M28 8 L31 5 M30 12 L34 11" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case 1:
      return (
        <>
          <path d="M7 28 Q12 22 18 26 Q24 30 28 24 Q31 18 26 15" fill="none" stroke="#5e9e3f" strokeWidth="5" strokeLinecap="round" />
          <path d="M7 28 Q12 22 18 26 Q24 30 28 24 Q31 18 26 15" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" opacity="0.5" />
          <ellipse cx="25" cy="13" rx="5" ry="4" fill="#5e9e3f" stroke={INK} strokeWidth="2" />
          <circle cx="26" cy="12" r="1" fill={INK} />
          <path d="M20 13 L16 12 M16 12 L14 10 M16 12 L14 14" stroke="#e0473d" strokeWidth="1.4" strokeLinecap="round" />
        </>
      );
    case 2:
      return (
        <>
          <path d="M19 31 C9 31 8 21 13 15 C14 20 17 20 17 17 C17 11 21 8 23 4 C25 10 31 14 30 22 C29 28 25 31 19 31 Z" fill="#f2672e" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M19 30 C14 30 14 25 17 22 C18 25 20 24 20 22 C23 24 24 30 19 30 Z" fill="#f8d14b" />
        </>
      );
    case 3:
      return (
        <>
          <path d="M19 2 V10" stroke={INK} strokeWidth="1.4" />
          {[-1, 1].map((d) => (
            <path key={d} d={`M19 18 L${19 + d * 9} 12 L${19 + d * 12} 15 M19 20 L${19 + d * 10} 19 L${19 + d * 13} 23 M19 22 L${19 + d * 9} 26 L${19 + d * 11} 30`} fill="none" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          ))}
          <ellipse cx="19" cy="20" rx="6" ry="7" fill="#5a4a6e" stroke={INK} strokeWidth="2" />
          <circle cx="19" cy="12" r="3.5" fill="#5a4a6e" stroke={INK} strokeWidth="2" />
        </>
      );
    default:
      return (
        <>
          <path d="M4 22 Q10 15 16 22 T28 22 T38 20 V32 H4 Z" fill="#5aa6e0" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M6 14 Q11 9 16 14 M20 11 Q25 6 30 11" fill="none" stroke="#5aa6e0" strokeWidth="2.5" strokeLinecap="round" />
        </>
      );
  }
}

/** 洞くつのカード（38×34）。宝石は数、わなは絵 */
export function CaveCard({ card, hot }: { card?: Card; hot?: boolean }) {
  if (card === undefined) return <span className="cv-card is-empty" aria-hidden />;
  const trap = trapOf(card);
  return (
    <span className={"cv-card" + (trap >= 0 ? " is-trap" : "") + (hot ? " is-hot" : "")}>
      <svg viewBox="0 0 38 34" aria-label={trap >= 0 ? "わな" : `宝石${card}`}>
        {trap >= 0 ? (
          <Trap k={trap} />
        ) : (
          <>
            <path d="M7 12 L12 6 H22 L27 12 L17 25 Z" fill="#59c3d9" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
            <path d="M7 12 H27 M12 6 L15 12 L17 25 M22 6 L19 12 L17 25" fill="none" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
            <text x="36.5" y="31.5" textAnchor="end" className="cv-num">
              {card}
            </text>
          </>
        )}
      </svg>
    </span>
  );
}

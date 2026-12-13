import type { Kind } from "./rules";

const INK = "#26324f";

/** にぎり：しゃり（白）の上にネタ */
function Nigiri({ top, band, stripes }: { top: string; band?: boolean; stripes?: boolean }) {
  return (
    <>
      <rect x="7" y="16" width="26" height="11" rx="5" fill="#fffdf6" stroke={INK} strokeWidth="2" />
      <path d="M4 17 Q4 9 12 9 H28 Q36 9 36 17 Q36 19 33 19 H7 Q4 19 4 17 Z" fill={top} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      {stripes && (
        <path d="M13 10 L10 18 M20 10 L17 18 M27 10 L24 18" stroke="#fff6ee" strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
      )}
      {band && <rect x="17" y="8" width="6" height="19" fill="#2b3b2e" stroke={INK} strokeWidth="1.5" />}
    </>
  );
}

function Roll({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#2b3b2e" stroke={INK} strokeWidth="1.6" />
      <circle cx={x} cy={y} r={r * 0.68} fill="#fffdf6" />
      <circle cx={x} cy={y} r={r * 0.28} fill="#e0473d" />
    </g>
  );
}

/** ネタの絵（40×32） */
export function SushiIcon({ kind, size = 28 }: { kind: Kind; size?: number }) {
  let body;
  switch (kind) {
    case "tamago":
      body = <Nigiri top="#f6d14b" band />;
      break;
    case "salmon":
      body = <Nigiri top="#f59a62" stripes />;
      break;
    case "maguro":
      body = <Nigiri top="#c9384a" />;
      break;
    case "ebi":
      body = (
        <>
          <rect x="7" y="16" width="26" height="11" rx="5" fill="#fffdf6" stroke={INK} strokeWidth="2" />
          <path d="M6 16 Q6 9 14 9 H29 L36 5 L34 12 L37 17 L30 17 H9 Q6 17 6 16 Z" fill="#f27a4f" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M13 10 V16 M19 10 V16 M25 10 V16" stroke="#fff1e6" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
      break;
    case "ikura":
      body = (
        <>
          <rect x="7" y="9" width="26" height="18" rx="5" fill="#2b3b2e" stroke={INK} strokeWidth="2" />
          {[11, 16, 21, 26, 29, 13.5, 18.5, 23.5].map((x, i) => (
            <circle key={i} cx={x} cy={i < 5 ? 10 : 6.5} r="3" fill="#f2672e" stroke={INK} strokeWidth="1" />
          ))}
        </>
      );
      break;
    case "maki1":
      body = <Roll x={20} y={17} r={10} />;
      break;
    case "maki2":
      body = (
        <>
          <Roll x={12} y={18} r={8} />
          <Roll x={28} y={18} r={8} />
        </>
      );
      break;
    case "maki3":
      body = (
        <>
          <Roll x={9} y={21} r={6.5} />
          <Roll x={20} y={11} r={6.5} />
          <Roll x={31} y={21} r={6.5} />
        </>
      );
      break;
    case "pudding":
      body = (
        <>
          <ellipse cx="20" cy="27" rx="15" ry="3" fill="#e8eef7" stroke={INK} strokeWidth="1.6" />
          <path d="M11 26 L14 9 Q20 6 26 9 L29 26 Z" fill="#f8d77a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M14 9 Q20 6 26 9 L26.6 13 Q20 15 13.4 13 Z" fill="#8a4a20" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        </>
      );
      break;
  }
  return (
    <svg className="su-icon" viewBox="0 0 40 32" width={size} height={(size * 32) / 40} aria-hidden>
      {body}
    </svg>
  );
}

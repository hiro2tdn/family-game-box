const INK = "#26324f";

/** カードの絵（40×40） */
function Icon({ c }: { c: number }) {
  switch (c) {
    case 1:
      return (
        <>
          <circle cx="17" cy="17" r="10" fill="#dff1fb" stroke={INK} strokeWidth="3" />
          <path d="M24 24 L34 34" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        </>
      );
    case 2:
      return (
        <>
          <circle cx="12" cy="21" r="7" fill="#dff1fb" stroke={INK} strokeWidth="2.6" />
          <circle cx="28" cy="21" r="7" fill="#dff1fb" stroke={INK} strokeWidth="2.6" />
          <path d="M19 20 Q20 17 21 20 M5 19 L2 15 M35 19 L38 15" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="13" cy="22" r="2.2" fill={INK} />
          <circle cx="29" cy="22" r="2.2" fill={INK} />
        </>
      );
    case 3:
      return (
        <>
          <path d="M20 6 V33 M12 34 H28 M6 12 H34" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M2 22 L6 12 L10 22 Z M30 22 L34 12 L38 22 Z" fill="#f2c230" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        </>
      );
    case 4:
      return (
        <>
          <path d="M20 4 L33 9 V19 C33 28 27 33 20 36 C13 33 7 28 7 19 V9 Z" fill="#7fc98f" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M14 19 L19 24 L27 14" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 5:
      return <path d="M20 20 m0 -2 a3 3 0 1 1 -3 4 a7 7 0 1 1 9 -9 a11 11 0 1 1 -16 13 a14 14 0 0 1 4 -17" fill="none" stroke="#5aa6e0" strokeWidth="3.2" strokeLinecap="round" />;
    case 6:
      return (
        <>
          <path d="M6 14 H30 L25 9 M34 26 H10 L15 31" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="8" cy="26" r="3" fill="#ec9a22" stroke={INK} strokeWidth="1.6" />
          <circle cx="32" cy="14" r="3" fill="#3f7fc8" stroke={INK} strokeWidth="1.6" />
        </>
      );
    case 7:
      return (
        <>
          <path d="M10 34 L24 16" stroke="#a0662e" strokeWidth="4" strokeLinecap="round" />
          <path d="M27 4 L29.5 10 L36 10.5 L31 14.5 L32.5 21 L27 17.5 L21.5 21 L23 14.5 L18 10.5 L24.5 10 Z" fill="#f2c230" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        </>
      );
    default:
      return (
        <>
          <rect x="5" y="16" width="30" height="18" rx="2" fill="#c9843c" stroke={INK} strokeWidth="2.4" />
          <path d="M5 17 Q5 7 20 7 Q35 7 35 17 Z" fill="#dd9a4e" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <rect x="17" y="15" width="6" height="7" rx="1" fill="#f2c230" stroke={INK} strokeWidth="1.8" />
          <path d="M8 11 L6 7 M32 11 L34 7 M20 4 V1" stroke="#f2c230" strokeWidth="2" strokeLinecap="round" />
        </>
      );
  }
}

const COLORS = ["", "#e8f1fb", "#efe8fb", "#fbf3dc", "#e3f5e6", "#e1f0fb", "#fde9dc", "#f7e9f6", "#fff3c9"];

/** ひみつの1枚のカード。c が 0 なら裏向き */
export function OneCard({ c, name, small }: { c: number; name: string; small?: boolean }) {
  return (
    <span className={"oc-card" + (small ? " is-small" : "") + (c ? "" : " is-back")} style={c ? { background: COLORS[c] } : undefined} aria-label={c ? `${c} ${name}` : "裏向きのカード"}>
      {c ? (
        <>
          <span className="oc-num">{c}</span>
          <svg viewBox="0 0 40 40" className="oc-icon" aria-hidden>
            <Icon c={c} />
          </svg>
          {!small && <span className="oc-name">{name}</span>}
        </>
      ) : null}
    </span>
  );
}

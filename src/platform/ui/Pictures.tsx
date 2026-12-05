/**
 * いろいろなゲームで使う、小さな絵（オリジナルの SVG。絵文字は使わない）。
 * PICTURES[i].name は、ひらがなの名前（ことばのゲームでも使う）
 */
import type { ReactNode } from "react";

export interface Picture {
  id: string;
  name: string;
  art: ReactNode;
}

const P = (id: string, name: string, art: ReactNode): Picture => ({ id, name, art });
const ink = "#26324f";

export const PICTURES: Picture[] = [
  P("inu", "いぬ", <>
    <ellipse cx="50" cy="58" rx="30" ry="26" fill="#e6b27a" stroke={ink} strokeWidth="4" />
    <ellipse cx="24" cy="44" rx="10" ry="18" fill="#b07a46" stroke={ink} strokeWidth="4" />
    <ellipse cx="76" cy="44" rx="10" ry="18" fill="#b07a46" stroke={ink} strokeWidth="4" />
    <circle cx="40" cy="54" r="4" fill={ink} /><circle cx="60" cy="54" r="4" fill={ink} />
    <ellipse cx="50" cy="66" rx="6" ry="4.5" fill={ink} />
  </>),
  P("neko", "ねこ", <>
    <path d="M18 80 V40 L26 14 L42 30 H58 L74 14 L82 40 V80z" fill="#9aa3b5" stroke={ink} strokeWidth="4" strokeLinejoin="round" />
    <circle cx="38" cy="52" r="4" fill={ink} /><circle cx="62" cy="52" r="4" fill={ink} />
    <path d="M46 62 h8 l-4 5z" fill="#e77a8e" />
    <path d="M20 62 h14 M20 70 h14 M66 62 h14 M66 70 h14" stroke={ink} strokeWidth="2.5" />
  </>),
  P("ringo", "りんご", <>
    <path d="M50 30 C 20 18, 10 60, 30 82 C 40 92, 46 86, 50 84 C 54 86, 60 92, 70 82 C 90 60, 80 18, 50 30z" fill="#d4463c" stroke={ink} strokeWidth="4" />
    <path d="M50 30 V14" stroke="#7a4a1e" strokeWidth="5" strokeLinecap="round" />
    <path d="M52 20 C 62 8, 76 12, 76 12 C 70 24, 58 24, 52 20z" fill="#3a9a5c" stroke={ink} strokeWidth="3" />
  </>),
  P("sakana", "さかな", <>
    <path d="M14 50 C 30 24, 64 24, 76 50 C 64 76, 30 76, 14 50z" fill="#3f7fc8" stroke={ink} strokeWidth="4" />
    <path d="M76 50 L92 34 V66z" fill="#3f7fc8" stroke={ink} strokeWidth="4" strokeLinejoin="round" />
    <circle cx="32" cy="46" r="4.5" fill="#fff" stroke={ink} strokeWidth="2" />
  </>),
  P("hoshi", "ほし", <path d="M50 10 L61 38 L91 40 L67 59 L75 88 L50 71 L25 88 L33 59 L9 40 L39 38z" fill="#f2c230" stroke={ink} strokeWidth="4" strokeLinejoin="round" />),
  P("ie", "いえ", <>
    <path d="M14 48 L50 16 L86 48" fill="#d4463c" stroke={ink} strokeWidth="4" strokeLinejoin="round" />
    <rect x="22" y="46" width="56" height="40" fill="#f6e3b8" stroke={ink} strokeWidth="4" />
    <rect x="42" y="60" width="16" height="26" fill="#a0662e" stroke={ink} strokeWidth="3" />
  </>),
  P("kuruma", "くるま", <>
    <path d="M10 66 V50 L26 46 L36 30 H64 L76 46 L90 50 V66z" fill="#3a9a5c" stroke={ink} strokeWidth="4" strokeLinejoin="round" />
    <circle cx="30" cy="68" r="10" fill={ink} /><circle cx="72" cy="68" r="10" fill={ink} />
    <path d="M40 34 H60 L68 46 H34z" fill="#bfe3f5" />
  </>),
  P("hana", "はな", <>
    {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="50" cy="28" rx="12" ry="18" fill="#f08fb5" stroke={ink} strokeWidth="3" transform={`rotate(${a} 50 46)`} />)}
    <circle cx="50" cy="46" r="10" fill="#f2c230" stroke={ink} strokeWidth="3" />
    <path d="M50 64 V94" stroke="#3a9a5c" strokeWidth="5" />
  </>),
  P("ki", "き", <>
    <rect x="42" y="60" width="16" height="32" fill="#a0662e" stroke={ink} strokeWidth="4" />
    <circle cx="50" cy="40" r="30" fill="#5cb85c" stroke={ink} strokeWidth="4" />
  </>),
  P("taiyou", "たいよう", <>
    {Array.from({ length: 8 }, (_, k) => <path key={k} d="M50 6 V18" stroke="#ec9a22" strokeWidth="6" strokeLinecap="round" transform={`rotate(${k * 45} 50 50)`} />)}
    <circle cx="50" cy="50" r="22" fill="#f2c230" stroke={ink} strokeWidth="4" />
  </>),
  P("tsuki", "つき", <path d="M62 10 A 40 40 0 1 0 90 66 A 32 32 0 1 1 62 10z" fill="#f6d55c" stroke={ink} strokeWidth="4" strokeLinejoin="round" />),
  P("booru", "ボール", <>
    <circle cx="50" cy="50" r="38" fill="#fff" stroke={ink} strokeWidth="4" />
    <path d="M12 50 H88 M50 12 C 30 30, 30 70, 50 88 M50 12 C 70 30, 70 70, 50 88" stroke="#d4463c" strokeWidth="4" fill="none" />
  </>),
  P("kasa", "かさ", <>
    <path d="M10 50 A 40 40 0 0 1 90 50 Q 80 42 70 50 Q 60 42 50 50 Q 40 42 30 50 Q 20 42 10 50z" fill="#8a5cc8" stroke={ink} strokeWidth="4" strokeLinejoin="round" />
    <path d="M50 50 V80 Q 50 90 40 88" stroke={ink} strokeWidth="5" fill="none" strokeLinecap="round" />
  </>),
  P("keeki", "ケーキ", <>
    <rect x="18" y="46" width="64" height="40" rx="6" fill="#f8e1c4" stroke={ink} strokeWidth="4" />
    <path d="M18 58 Q 34 66 50 58 Q 66 66 82 58" stroke="#f08fb5" strokeWidth="6" fill="none" />
    <circle cx="50" cy="38" r="8" fill="#d4463c" stroke={ink} strokeWidth="3" />
  </>),
  P("kutsu", "くつ", <path d="M16 30 H40 V54 L80 60 Q 92 64 90 78 H16z" fill="#2a9fa8" stroke={ink} strokeWidth="4" strokeLinejoin="round" />),
  P("fune", "ふね", <>
    <path d="M10 60 H90 L76 84 H24z" fill="#a0662e" stroke={ink} strokeWidth="4" strokeLinejoin="round" />
    <path d="M50 12 V60 M50 14 L80 52 H50z" fill="#fff" stroke={ink} strokeWidth="4" strokeLinejoin="round" />
  </>),
  P("kame", "かめ", <>
    <ellipse cx="50" cy="56" rx="32" ry="22" fill="#5cb85c" stroke={ink} strokeWidth="4" />
    <circle cx="86" cy="52" r="9" fill="#9bd68a" stroke={ink} strokeWidth="4" />
    <path d="M34 42 L50 36 L66 42 L60 62 H40z" fill="none" stroke={ink} strokeWidth="3" />
    <circle cx="88" cy="50" r="2.5" fill={ink} />
  </>),
  P("tori", "とり", <>
    <ellipse cx="46" cy="56" rx="30" ry="24" fill="#f2c230" stroke={ink} strokeWidth="4" />
    <path d="M74 50 L90 54 L74 60z" fill="#ec9a22" stroke={ink} strokeWidth="3" strokeLinejoin="round" />
    <circle cx="64" cy="48" r="4" fill={ink} />
    <path d="M30 52 Q 40 66 52 54" stroke={ink} strokeWidth="3" fill="none" />
  </>),
];

/** 絵を1つ出す */
export function PictureArt({ pic, size = 56 }: { pic: Picture; size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={pic.name}>
      {pic.art}
    </svg>
  );
}

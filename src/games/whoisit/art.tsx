import type { Who } from "./rules";

/** 服の色（赤・青・黄・緑） */
export const SHIRTS = ["#e2483d", "#3b7ddd", "#f2c230", "#43a55a"];
const FUR = ["#d9a066", "#a9a9b3", "#f6f2ea", "#9a6a43", "#f2a7b5"];
const DARK = ["#a8703e", "#7d7d88", "#e7b9c4", "#6e4a2c", "#d97f92"];
const LINE = "#2a2f45";

/** 耳（動物ごと） */
function Ears({ animal }: { animal: number }) {
  const fur = FUR[animal];
  const dark = DARK[animal];
  switch (animal) {
    case 0: // いぬ：たれ耳
      return (
        <>
          <ellipse cx="27" cy="50" rx="8" ry="15" fill={dark} transform="rotate(18 27 50)" />
          <ellipse cx="73" cy="50" rx="8" ry="15" fill={dark} transform="rotate(-18 73 50)" />
        </>
      );
    case 1: // ねこ：三角の耳
      return (
        <>
          <path d="M28 38 L32 16 L46 28 Z" fill={fur} stroke={LINE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M72 38 L68 16 L54 28 Z" fill={fur} stroke={LINE} strokeWidth="2" strokeLinejoin="round" />
        </>
      );
    case 2: // うさぎ：長い耳
      return (
        <>
          <ellipse cx="40" cy="18" rx="7" ry="17" fill={fur} stroke={LINE} strokeWidth="2" />
          <ellipse cx="60" cy="18" rx="7" ry="17" fill={fur} stroke={LINE} strokeWidth="2" />
          <ellipse cx="40" cy="19" rx="3" ry="11" fill={dark} />
          <ellipse cx="60" cy="19" rx="3" ry="11" fill={dark} />
        </>
      );
    case 3: // くま：まるい耳
      return (
        <>
          <circle cx="31" cy="29" r="9" fill={fur} stroke={LINE} strokeWidth="2" />
          <circle cx="69" cy="29" r="9" fill={fur} stroke={LINE} strokeWidth="2" />
          <circle cx="31" cy="29" r="4" fill={dark} />
          <circle cx="69" cy="29" r="4" fill={dark} />
        </>
      );
    default: // ぶた：小さな三角の耳
      return (
        <>
          <path d="M31 33 L32 21 L43 28 Z" fill={dark} stroke={LINE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M69 33 L68 21 L57 28 Z" fill={dark} stroke={LINE} strokeWidth="2" strokeLinejoin="round" />
        </>
      );
  }
}

/** 持ち物（ぼうし・めがね・リボン） */
function Item({ item }: { item: number }) {
  if (item === 0)
    return (
      <>
        <rect x="30" y="25" width="40" height="5" rx="2" fill="#3a3f5c" />
        <rect x="37" y="9" width="26" height="18" rx="3" fill="#3a3f5c" />
        <rect x="37" y="21" width="26" height="4" fill="#d9483b" />
      </>
    );
  if (item === 1)
    return (
      <g fill="none" stroke={LINE} strokeWidth="2.5">
        <circle cx="41" cy="47" r="7" fill="rgba(255,255,255,0.35)" />
        <circle cx="59" cy="47" r="7" fill="rgba(255,255,255,0.35)" />
        <path d="M48 47 h4" />
      </g>
    );
  if (item === 2)
    return (
      <g transform="translate(64 28) rotate(15)">
        <path d="M0 0 L-12 -8 L-12 8 Z M0 0 L12 -8 L12 8 Z" fill="#e05a8a" stroke={LINE} strokeWidth="1.5" strokeLinejoin="round" />
        <circle r="3.5" fill="#c23d6f" stroke={LINE} strokeWidth="1.5" />
      </g>
    );
  return null;
}

/** どうぶつの子の絵（オリジナル） */
export function WhoArt({ who, size }: { who: Who; size?: number | string }) {
  const fur = FUR[who.animal];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <path d="M22 100 C22 78 34 70 50 70 C66 70 78 78 78 100 Z" fill={SHIRTS[who.color]} stroke={LINE} strokeWidth="2" />
      <Ears animal={who.animal} />
      <circle cx="50" cy="48" r="23" fill={fur} stroke={LINE} strokeWidth="2" />
      <circle cx="41" cy="47" r="2.6" fill={LINE} />
      <circle cx="59" cy="47" r="2.6" fill={LINE} />
      {who.animal === 4 ? (
        <>
          <ellipse cx="50" cy="57" rx="8" ry="5.5" fill={DARK[4]} stroke={LINE} strokeWidth="1.5" />
          <circle cx="47" cy="57" r="1.4" fill={LINE} />
          <circle cx="53" cy="57" r="1.4" fill={LINE} />
        </>
      ) : (
        <>
          <ellipse cx="50" cy="55" rx="3.2" ry="2.4" fill={LINE} />
          <path d="M45 59 Q50 63 55 59" fill="none" stroke={LINE} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      <Item item={who.item} />
    </svg>
  );
}

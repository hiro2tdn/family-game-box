import { FUDA, MONTH_NAMES } from "./rules";

/**
 * 花札の絵（オリジナルの簡単な絵）。左上に月の数字、下に月の草花、上に札の種類（光・タネ・短冊）の印。
 * viewBox 40×60
 */
const NAVY = "#26324f";
const MONTH_BG = ["", "#e8f2e1", "#fbe6ea", "#fde9f1", "#efe6f7", "#e5ecfa", "#fbe5e2", "#f5e6ee", "#f4ecd6", "#fbf3d2", "#fbe7d8", "#e4f0e6", "#ece7f5"];

function Plant({ month }: { month: number }) {
  switch (month) {
    case 1: // 松
      return (
        <g stroke={NAVY} strokeWidth="1">
          <path d="M20 58 L20 40" stroke="#7a4a2a" strokeWidth="3" />
          <ellipse cx="13" cy="44" rx="9" ry="5" fill="#3d8a4a" />
          <ellipse cx="27" cy="40" rx="9" ry="5" fill="#3d8a4a" />
          <ellipse cx="20" cy="50" rx="8" ry="4" fill="#2f7a3d" />
        </g>
      );
    case 2: // 梅
      return (
        <g stroke={NAVY} strokeWidth="1">
          <path d="M4 58 Q14 44 34 36" fill="none" stroke="#6b4226" strokeWidth="2.5" />
          {[
            [12, 46],
            [22, 41],
            [31, 37],
            [16, 53],
          ].map(([x, y], k) => (
            <circle key={k} cx={x} cy={y} r="4" fill="#e0405a" />
          ))}
        </g>
      );
    case 3: // 桜
      return (
        <g stroke={NAVY} strokeWidth="1">
          {[
            [10, 46],
            [20, 42],
            [30, 47],
            [15, 54],
            [26, 54],
          ].map(([x, y], k) => (
            <g key={k}>
              <circle cx={x} cy={y} r="5" fill="#f6a9c4" />
              <circle cx={x} cy={y} r="1.5" fill="#d44" stroke="none" />
            </g>
          ))}
        </g>
      );
    case 4: // 藤
      return (
        <g stroke={NAVY} strokeWidth="1">
          {[9, 20, 31].map((x, k) => (
            <path key={k} d={`M${x - 4} 38 Q${x} 58 ${x + 4} 38 Z`} fill="#9b6fd0" />
          ))}
        </g>
      );
    case 5: // 菖蒲
      return (
        <g stroke={NAVY} strokeWidth="1">
          <path d="M10 58 L14 40 M20 58 L20 38 M30 58 L26 40" stroke="#3d8a4a" strokeWidth="2.5" />
          <path d="M14 40 l-4 -4 l4 -3 l4 3 Z" fill="#4a5fd0" />
          <path d="M26 40 l-4 -4 l4 -3 l4 3 Z" fill="#4a5fd0" />
        </g>
      );
    case 6: // 牡丹
      return (
        <g stroke={NAVY} strokeWidth="1">
          <ellipse cx="9" cy="52" rx="6" ry="3" fill="#3d8a4a" />
          <ellipse cx="31" cy="52" rx="6" ry="3" fill="#3d8a4a" />
          <circle cx="20" cy="47" r="9" fill="#e5484d" />
          <circle cx="20" cy="47" r="4.5" fill="#f2737a" />
        </g>
      );
    case 7: // 萩
      return (
        <g stroke={NAVY} strokeWidth="1">
          <path d="M6 58 Q10 40 22 36 M20 58 Q26 44 36 40" fill="none" stroke="#5a7a3d" strokeWidth="1.8" />
          {[
            [11, 44],
            [16, 39],
            [27, 45],
            [32, 41],
            [8, 51],
            [23, 51],
          ].map(([x, y], k) => (
            <circle key={k} cx={x} cy={y} r="2.6" fill="#c2407a" />
          ))}
        </g>
      );
    case 8: // 芒
      return (
        <g stroke={NAVY} strokeWidth="1">
          <path d="M0 58 Q20 34 40 58 Z" fill="#7a6a3a" />
          <path d="M12 54 L14 44 M20 52 L20 40 M28 54 L26 44" stroke="#f4ecd6" strokeWidth="1.5" />
        </g>
      );
    case 9: // 菊
      return (
        <g stroke={NAVY} strokeWidth="1">
          {Array.from({ length: 10 }, (_, k) => {
            const a = (k / 10) * Math.PI * 2;
            return <ellipse key={k} cx={20 + Math.cos(a) * 6} cy={48 + Math.sin(a) * 6} rx="3.2" ry="3.2" fill="#f2c230" />;
          })}
          <circle cx="20" cy="48" r="3.5" fill="#d98b1a" />
        </g>
      );
    case 10: // 紅葉
      return (
        <g stroke={NAVY} strokeWidth="1">
          {[
            [11, 44, "#e2562c"],
            [27, 42, "#d23c2c"],
            [19, 53, "#ef8a2c"],
          ].map(([x, y, c], k) => (
            <path
              key={k}
              d={`M${x} ${Number(y) - 6} l2 4 l5 -1 l-3 4 l4 3 l-5 0 l-3 4 l-3 -4 l-5 0 l4 -3 l-3 -4 l5 1 Z`}
              fill={String(c)}
            />
          ))}
        </g>
      );
    case 11: // 柳
      return (
        <g fill="none" stroke="#3d8a4a" strokeWidth="1.6">
          <path d="M6 36 Q8 48 6 58 M14 36 Q16 48 14 58 M22 36 Q24 48 22 58 M30 36 Q32 48 30 58" />
          <path d="M2 36 L38 36" stroke="#6b4226" strokeWidth="2" />
        </g>
      );
    default: // 桐
      return (
        <g stroke={NAVY} strokeWidth="1">
          <path d="M6 58 Q20 40 34 58 Z" fill="#4a8a5a" />
          <circle cx="14" cy="40" r="3" fill="#9b6fd0" />
          <circle cx="20" cy="37" r="3" fill="#9b6fd0" />
          <circle cx="26" cy="40" r="3" fill="#9b6fd0" />
        </g>
      );
  }
}

/** 光・タネ・短冊の印（札の上半分） */
function Mark({ id }: { id: number }) {
  const f = FUDA[id];
  if (f.kind === "hikari") {
    const fill = f.tag === "moon" ? "#fdf3c4" : f.tag === "rain" ? "#9aa7c7" : "#e5484d";
    return (
      <g>
        <circle cx="20" cy="18" r="11" fill={fill} stroke={NAVY} strokeWidth="1.2" />
        <text x="20" y="22.5" textAnchor="middle" fontSize="12" fontWeight="700" fill={f.tag === "sakura" || !f.tag ? "#fff" : NAVY}>
          光
        </text>
      </g>
    );
  }
  if (f.kind === "tan") {
    const fill = f.ribbon === "ao" ? "#3b5bd0" : "#e0383e";
    return (
      <g>
        <path d="M14 8 L26 8 L26 32 L20 28 L14 32 Z" fill={fill} stroke={NAVY} strokeWidth="1.2" />
        {f.ribbon !== "red" && <path d="M20 12 L20 25" stroke={f.ribbon === "ao" ? "#fff" : "#26324f"} strokeWidth="1.6" strokeDasharray="2.5 1.5" />}
      </g>
    );
  }
  if (f.kind === "tane") {
    const label = f.tag === "sake" ? "盃" : f.tag === "ino" ? "猪" : f.tag === "shika" ? "鹿" : f.tag === "cho" ? "蝶" : "タネ";
    const special = !!f.tag;
    return (
      <g>
        <rect x="8" y="9" width="24" height="18" rx="6" fill={special ? "#f2c230" : "#fff"} stroke={NAVY} strokeWidth="1.2" />
        <text x="20" y="22" textAnchor="middle" fontSize={special ? 12 : 8.5} fontWeight="700" fill={NAVY}>
          {label}
        </text>
      </g>
    );
  }
  return null;
}

export function FudaArt({ id }: { id: number }) {
  const f = FUDA[id];
  return (
    <svg className="kk-art" viewBox="0 0 40 60" aria-hidden="true">
      <rect x="1" y="1" width="38" height="58" rx="4" fill={MONTH_BG[f.month]} stroke={NAVY} strokeWidth="1.5" />
      <Plant month={f.month} />
      <Mark id={id} />
      <text x="4" y="10" fontSize="8" fontWeight="700" fill={NAVY}>
        {f.month}
      </text>
    </svg>
  );
}

export function FudaBack() {
  return (
    <svg className="kk-art" viewBox="0 0 40 60" aria-hidden="true">
      <rect x="1" y="1" width="38" height="58" rx="4" fill="#8c2f2f" stroke={NAVY} strokeWidth="1.5" />
      <rect x="6" y="6" width="28" height="48" rx="2" fill="none" stroke="#c45a4a" strokeWidth="1.5" />
    </svg>
  );
}

export const monthLabel = (id: number) => `${FUDA[id].month}月 ${MONTH_NAMES[FUDA[id].month]}`;

/**
 * 見た目（src/shared/avatar.ts）の顔の絵。背景の色は color（その人の色・席の色）で、柄だけ見た目から。
 * まわりを丸く切るのは CSS（.avatar）。小さく出しても見分けられるよう、顔を大きく描く
 */
import type { ReactNode } from "react";
import { LOOK_PARTS, type Look, type LookKey } from "../../shared/avatar";
import "./avatar.css";

const INK = "#26324f";
const SKINS = ["#ffe3cc", "#fbd0ab", "#eab488", "#c98a5c", "#8f5c3c"];
const HAIRS = ["#3a3338", "#5f4030", "#9a6238", "#e3b04a", "#a9adb8", "#f3f1ea", "#c8503e", "#d97aa6"];
const CLOTHS = ["#d4463c", "#ec9a22", "#f2c230", "#3a9a5c", "#3f7fc8", "#8a5cc8", "#d0508e", "#f7f5ee"];

/** 色を選ぶパーツの色（選ぶ画面で、色の丸として出す） */
export const LOOK_COLORS: Partial<Record<LookKey, readonly string[]>> = {
  skin: SKINS,
  hairColor: HAIRS,
  hatColor: CLOTHS,
  clothesColor: CLOTHS,
};

const line = { stroke: INK, strokeWidth: 2, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const stroke = { ...line, fill: "none" } as const;

/** 背景の柄（白をうすく重ねる） */
const PATTERNS: ReactNode[] = [
  null,
  // 水玉
  [8, 24, 40, 56].flatMap((y, r) => [0, 16, 32, 48, 64].map((x) => <circle key={`${x}-${y}`} cx={x + (r % 2) * 8} cy={y} r="3.2" />)),
  // しま
  [-40, -24, -8, 8, 24, 40, 56].map((x) => <path key={x} d={`M${x} 64 L${x + 64} 0 h7 L${x + 7} 64 Z`} />),
  // 星
  [[10, 16], [54, 16], [32, 5], [7, 40], [57, 40]].map(([x, y]) => (
    <path key={`${x}-${y}`} transform={`translate(${x} ${y})`} d="M0 -6 L1.8 -1.9 L6 -1.7 L2.8 1.2 L3.8 5.6 L0 3.2 L-3.8 5.6 L-2.8 1.2 L-6 -1.7 L-1.8 -1.9 Z" />
  )),
  // チェック
  [0, 16, 32, 48].flatMap((y) => [0, 16, 32, 48].filter((x) => (x + y) % 32 === 0).map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="16" height="16" />)),
  // ハート
  [[10, 16], [54, 16], [32, 5], [7, 40], [57, 40]].map(([x, y]) => (
    <path key={`${x}-${y}`} transform={`translate(${x} ${y})`} d="M0 5.5 C-8 0 -5.5 -5.5 -2.6 -5 C-1 -4.8 0 -3 0 -3 C0 -3 1 -4.8 2.6 -5 C5.5 -5.5 8 0 0 5.5 Z" />
  )),
];

/** 髪の後ろ側（頭より後ろに描く） */
const hairBack = (n: number, fill: string): ReactNode => {
  const s = { ...line, fill };
  switch (n) {
    case 4: // ロング
      return <path {...s} d="M13 32 C12 12 52 12 51 32 L53 58 L11 58 Z" />;
    case 5: // ボブ
      return <path {...s} d="M12 32 C11 11 53 11 52 32 L53 46 C48 51 42 50 40 46 L24 46 C22 50 16 51 11 46 Z" />;
    case 6: // ツインテール
      return (
        <>
          <path {...s} d="M15 26 C4 22 1 38 5 50 C11 49 15 40 17 33 Z" />
          <path {...s} d="M49 26 C60 22 63 38 59 50 C53 49 49 40 47 33 Z" />
        </>
      );
    case 7: // おだんご
      return <circle {...s} cx="32" cy="10" r="7.5" />;
    case 8: // くるくる
      return (
        <>
          {[[15, 40], [49, 40], [12, 30], [52, 30], [17, 20], [47, 20]].map(([x, y]) => (
            <circle key={`${x}-${y}`} {...s} cx={x} cy={y} r="7" />
          ))}
        </>
      );
    case 10: // ポニーテール
      return <path {...s} d="M42 15 C58 8 64 26 56 46 C50 42 51 28 44 23 Z" />;
    default:
      return null;
  }
};

/** 髪の前側（頭の上に描く） */
const hairFront = (n: number, fill: string): ReactNode => {
  const s = { ...line, fill };
  switch (n) {
    case 1: // ショート
      return <path {...s} d="M15 33 C12 10 52 10 49 33 C47 29 46 27 44 25 C40 27 37 26 35 23 C31 27 25 28 21 25 C18 27 17 30 15 33 Z" />;
    case 2: // マッシュ
      return <path {...s} d="M13 36 C9 9 55 9 51 36 C49 34 48 31 48 29 L16 29 C16 31 15 34 13 36 Z" />;
    case 3: // つんつん
      return <path {...s} d="M15 32 L10 23 L16 22 L14 12 L23 15 L27 6 L34 13 L43 7 L44 15 L52 14 L48 22 L54 25 L49 32 L44 25 L39 28 L34 23 L28 28 L22 24 Z" />;
    case 4: // ロング
    case 5: // ボブ
      return <path {...s} d="M15 34 C11 11 53 11 49 34 C46 30 45 27 44 24 C35 27 26 27 20 24 C19 28 18 31 15 34 Z" />;
    case 6: // ツインテール
    case 7: // おだんご
    case 10: // ポニーテール
      return <path {...s} d="M15 32 C12 11 52 11 49 32 C46 24 39 21 32 18 C25 21 18 24 15 32 Z" />;
    case 8: // くるくる
      return (
        <>
          {[[19, 21], [45, 21], [26, 16], [38, 16], [32, 20]].map(([x, y]) => (
            <circle key={`${x}-${y}`} {...s} cx={x} cy={y} r="6" />
          ))}
        </>
      );
    case 9: // 七三
      return <path {...s} d="M15 32 C11 10 53 10 49 32 C48 28 46 25 43 23 C34 24 28 21 24 17 C23 23 18 26 15 32 Z" />;
    case 11: // 横だけ
      return (
        <>
          <path {...s} d="M16 25 C10 26 11 37 15 39 C17 35 17 30 16 25 Z" />
          <path {...s} d="M48 25 C54 26 53 37 49 39 C47 35 47 30 48 25 Z" />
        </>
      );
    default:
      return null;
  }
};

const both = (f: (x: number) => ReactNode) => (
  <>
    {f(25)}
    {f(39)}
  </>
);
const EYES: ReactNode[] = [
  both((x) => <circle cx={x} cy="35" r="2.4" fill={INK} />),
  // ぱっちり
  both((x) => (
    <g>
      <ellipse cx={x} cy="35" rx="3.4" ry="4.2" fill={INK} />
      <circle cx={x + 1.1} cy="33.4" r="1.4" fill="#fff" />
    </g>
  )),
  // にこにこ
  both((x) => <path {...stroke} strokeWidth={2.4} d={`M${x - 3.5} 36 Q${x} 31 ${x + 3.5} 36`} />),
  // ねむい
  both((x) => <path {...stroke} strokeWidth={2.4} d={`M${x - 3.5} 34.5 Q${x} 38 ${x + 3.5} 34.5`} />),
  // ウインク
  <>
    <circle cx="25" cy="35" r="2.6" fill={INK} />
    <path {...stroke} strokeWidth={2.4} d="M42.5 32.5 L36.5 35 L42.5 37.5" />
  </>,
  // まんまる
  both((x) => (
    <g>
      <circle cx={x} cy="35" r="4.4" fill="#fff" stroke={INK} strokeWidth="1.6" />
      <circle cx={x} cy="35" r="1.9" fill={INK} />
    </g>
  )),
  // きりっ
  <>
    <circle cx="25" cy="36" r="2.4" fill={INK} />
    <circle cx="39" cy="36" r="2.4" fill={INK} />
    <path {...stroke} strokeWidth={2.4} d="M21 30.5 L28 32.5 M43 30.5 L36 32.5" />
  </>,
  // まつげ
  both((x) => (
    <g>
      <circle cx={x} cy="35.5" r="2.7" fill={INK} />
      <path {...stroke} strokeWidth={1.6} d={x < 32 ? "M23 33.5 L20.5 32 M24.5 32.5 L23 30.3" : "M41 33.5 L43.5 32 M39.5 32.5 L41 30.3"} />
    </g>
  )),
];

const MOUTHS: ReactNode[] = [
  <path key="m" {...stroke} d="M27.5 42 Q32 46 36.5 42" />,
  // 大きく笑う
  <path key="m" {...line} strokeWidth={1.6} fill="#b8433f" d="M26.5 41 H37.5 C37.5 48.5 26.5 48.5 26.5 41 Z" />,
  // まっすぐ
  <path key="m" {...stroke} d="M28 43.5 H36" />,
  // お
  <ellipse key="m" cx="32" cy="43.5" rx="2.4" ry="3" fill="#b8433f" stroke={INK} strokeWidth="1.6" />,
  // ω
  <path key="m" {...stroke} d="M26.5 42 Q29.3 45.5 32 42 Q34.7 45.5 37.5 42" />,
  // ぺろっ
  <g key="m">
    <path d="M32 43.5 H36.5 V46 A2.2 2.2 0 0 1 32 46 Z" fill="#e8798a" stroke={INK} strokeWidth="1.4" />
    <path {...stroke} d="M27 42.5 Q32 45 37.5 42" />
  </g>,
  // への字
  <path key="m" {...stroke} d="M27.5 45 Q32 41 36.5 45" />,
  // にやり
  <path key="m" {...stroke} d="M28 43.5 Q34 45.5 37 41" />,
];

const deco = (n: number, hair: string): ReactNode => {
  switch (n) {
    case 1: // ほっぺ
      return (
        <g fill="#f0808a" opacity="0.65">
          <ellipse cx="20.5" cy="41" rx="3.4" ry="2.4" />
          <ellipse cx="43.5" cy="41" rx="3.4" ry="2.4" />
        </g>
      );
    case 2: // そばかす
      return (
        <g fill="#a65f3a">
          {[[19.5, 40], [22.5, 41.5], [20.5, 43], [44.5, 40], [41.5, 41.5], [43.5, 43]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="0.9" />
          ))}
        </g>
      );
    case 3: // ほくろ
      return <circle cx="41" cy="44" r="1.3" fill={INK} />;
    case 4: // 口ひげ
      return <path {...line} strokeWidth={1.4} fill={hair} d="M32 38.8 C28 36.8 24.5 39 22.5 41.8 C26 42.6 30 42.4 32 40.8 C34 42.4 38 42.6 41.5 41.8 C39.5 39 36 36.8 32 38.8 Z" />;
    case 5: // ばんそうこう
      return (
        <g transform="rotate(-20 21 42)">
          <rect x="16.5" y="40" width="9" height="4" rx="2" fill="#f3d9a8" stroke={INK} strokeWidth="1.2" />
          <path d="M20 40.5 V43.5 M22 40.5 V43.5" stroke={INK} strokeWidth="0.8" />
        </g>
      );
    default:
      return null;
  }
};

const GLASSES: ReactNode[] = [
  null,
  <g key="g" {...stroke}>
    <circle cx="25" cy="35" r="5.8" fill="#ffffff55" />
    <circle cx="39" cy="35" r="5.8" fill="#ffffff55" />
    <path d="M30.8 34.5 Q32 33.5 33.2 34.5 M19.2 34 L16 33 M44.8 34 L48 33" />
  </g>,
  <g key="g" {...stroke}>
    <rect x="18.8" y="30.5" width="11.6" height="9" rx="2" fill="#ffffff55" />
    <rect x="33.6" y="30.5" width="11.6" height="9" rx="2" fill="#ffffff55" />
    <path d="M30.4 34 H33.6 M18.8 33.5 L16 33 M45.2 33.5 L48 33" />
  </g>,
  // サングラス
  <g key="g">
    <path {...line} fill={INK} d="M18.5 31 H45.5 V35 C45.5 41 34.5 41 33.3 34.5 H30.7 C29.5 41 18.5 41 18.5 35 Z" />
    <path d="M22 33 L25 33 M37 33 L40 33" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
  </g>,
];

const hat = (n: number, fill: string): ReactNode => {
  const s = { ...line, fill };
  switch (n) {
    case 1: // 野球帽
      return (
        <>
          <path {...s} d="M14 25 C14 5 50 5 50 25 Z" />
          <path {...s} d="M29 22 C41 20 55 21 60 27 C52 29 38 28 29 26 Z" />
          <circle cx="32" cy="10" r="1.8" fill={INK} />
        </>
      );
    case 2: // ニット帽
      return (
        <>
          <circle cx="32" cy="7" r="5" {...line} fill="#fff" />
          <path {...s} d="M14 24 C14 6 50 6 50 24 Z" />
          <rect x="12" y="20" width="40" height="7.5" rx="3.7" {...line} fill="#fff" />
        </>
      );
    case 3: // 麦わら帽子
      return (
        <>
          <ellipse cx="32" cy="24" rx="27" ry="5" {...line} fill="#f0d088" />
          <path {...line} fill="#f0d088" d="M18 23 C18 5 46 5 46 23 Z" />
          <path {...line} strokeWidth={1.4} fill={fill} d="M18 18.5 H46 L46 23 C38 25 26 25 18 23 Z" />
        </>
      );
    case 4: // リボン
      return (
        <g transform="translate(44 16) rotate(20)">
          <path {...s} d="M0 0 L-10 -7 V7 Z M0 0 L10 -7 V7 Z" />
          <circle {...s} r="3.2" />
        </g>
      );
    case 5: // 王冠
      return (
        <>
          <path {...line} fill="#f2c230" d="M17 24 L15 8 L24.5 15 L32 5 L39.5 15 L49 8 L47 24 Z" />
          <circle cx="32" cy="18.5" r="2.6" fill={fill} stroke={INK} strokeWidth="1.2" />
        </>
      );
    case 6: // とんがり帽子
      return (
        <>
          <path {...s} d="M20 23 L32 1 L44 23 C36 26 28 26 20 23 Z" />
          <circle cx="29" cy="18.5" r="1.8" fill="#fff" />
          <circle cx="36" cy="20" r="1.8" fill="#fff" />
          <circle cx="32.5" cy="11.5" r="1.6" fill="#fff" />
        </>
      );
    case 7: // シルクハット
      return (
        <>
          <path {...line} fill="#4a5470" d="M20 22 L18 4 H46 L44 22 Z" />
          <path {...line} strokeWidth={1.4} fill={fill} d="M19.4 16.5 H44.6 L44 22 H20 Z" />
          <rect x="11" y="21" width="42" height="4.6" rx="2.3" {...line} fill="#4a5470" />
        </>
      );
    default:
      return null;
  }
};

const BODY = "M8 66 C8 54 18 51 25 50 L39 50 C46 51 56 54 56 66 Z";
const clothes = (n: number, fill: string, skin: string): ReactNode => {
  const body = <path {...line} fill={fill} d={BODY} />;
  const neck = <path {...line} fill={skin} d="M26 49.5 C26 57 38 57 38 49.5 Z" />;
  const mark = fill === "#f7f5ee" ? "#3f7fc8" : "#fff";
  switch (n) {
    case 1: // えり付き
      return (
        <>
          {body}
          {neck}
          <path {...line} fill="#fff" d="M25 49 L32 57 L25 61 L20 52 Z M39 49 L32 57 L39 61 L44 52 Z" />
        </>
      );
    case 2: // ボーダー
      return (
        <>
          {body}
          <path d="M11 58 H53" stroke={mark} strokeWidth="3" />
          <path d={BODY} {...stroke} />
          {neck}
        </>
      );
    case 3: // パーカー
      return (
        <>
          {body}
          <path {...line} fill={fill} d="M20 51 C22 62 42 62 44 51 L39 48 H25 Z" />
          {neck}
          <path d="M28 58 V63 M36 58 V63" stroke={mark} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 4: // オーバーオール
      return (
        <>
          <path {...line} fill="#fff" d={BODY} />
          {neck}
          <path {...line} fill={fill} d="M17 52 L22 51 L24 59 H40 L42 51 L47 52 V66 H17 Z" />
        </>
      );
    case 5: // ネクタイ
      return (
        <>
          <path {...line} fill="#fff" d={BODY} />
          {neck}
          <path {...line} strokeWidth={1.6} fill={fill} d="M29 54.5 H35 L34 58 L36.5 66 H27.5 L30 58 Z" />
        </>
      );
    default:
      return (
        <>
          {body}
          {neck}
        </>
      );
  }
};

/** 顔の絵。color は背景の色（CSS の色）。飾りなので、名前は隣の文字で伝える */
export function Avatar({ look, color, className }: { look: Look; color: string; className?: string }) {
  const at = (key: LookKey) => look[LOOK_PARTS.findIndex((p) => p.key === key)] ?? 0;
  const skin = SKINS[at("skin")];
  const hair = HAIRS[at("hairColor")];
  const hatNo = at("hat");
  return (
    <svg className={"avatar" + (className ? ` ${className}` : "")} viewBox="0 0 64 64" style={{ background: color }} aria-hidden>
      <g fill="#fff" opacity="0.38">{PATTERNS[at("pattern")]}</g>
      {hairBack(hatNo > 0 && hatNo !== 4 && at("hair") === 7 ? 0 : at("hair"), hair)}
      {clothes(at("clothes"), CLOTHS[at("clothesColor")], skin)}
      <circle cx="15" cy="36" r="4" {...line} fill={skin} />
      <circle cx="49" cy="36" r="4" {...line} fill={skin} />
      <path {...line} fill={skin} d="M15 32 C15 13 49 13 49 32 C49 45 41 52 32 52 C23 52 15 45 15 32 Z" />
      {deco(at("deco"), hair)}
      {EYES[at("eyes")]}
      {MOUTHS[at("mouth")]}
      {hairFront(at("hair"), hair)}
      {GLASSES[at("glasses")]}
      {hat(hatNo, CLOTHS[at("hatColor")])}
    </svg>
  );
}

/** CPU の顔（ロボット） */
export function CpuAvatar({ color }: { color: string }) {
  return (
    <svg className="avatar" viewBox="0 0 64 64" style={{ background: color }} aria-hidden>
      <path {...line} fill="#aab4c6" d="M14 66 V58 C14 54 18 53 22 53 H42 C46 53 50 54 50 58 V66 Z" />
      <path {...stroke} d="M32 17 V9" />
      <circle cx="32" cy="8" r="3.6" {...line} fill="#f2c230" />
      <rect x="8" y="28" width="7" height="13" rx="2.5" {...line} fill="#8f9bb2" />
      <rect x="49" y="28" width="7" height="13" rx="2.5" {...line} fill="#8f9bb2" />
      <rect x="13" y="17" width="38" height="35" rx="8" {...line} fill="#dfe5ee" />
      <circle cx="24" cy="32" r="4.6" fill={INK} />
      <circle cx="40" cy="32" r="4.6" fill={INK} />
      <circle cx="25.4" cy="30.5" r="1.5" fill="#fff" />
      <circle cx="41.4" cy="30.5" r="1.5" fill="#fff" />
      <path {...stroke} d="M25 43.5 H39 M29.5 41.5 V45.5 M34.5 41.5 V45.5" />
    </svg>
  );
}

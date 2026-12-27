/**
 * 見た目（src/shared/avatar.ts）の顔の絵。背景の色は color（その人の色・席の色）で、柄だけ見た目から。
 * まわりを丸く切るのは CSS（.avatar）。小さく出しても見分けられて可愛く見えるよう、
 * 丸い大きな頭に、目を大きく低めに、口を目の近くに描く
 */
import type { ReactNode } from "react";
import { LOOK_PARTS, type Look, type LookKey } from "../../shared/avatar";
import "./avatar.css";

const INK = "#26324f";
const SKINS = ["#ffe8d6", "#ffd8b8", "#f3c197", "#d69a6c", "#a56c48"];
const HAIRS = ["#4a4250", "#7a5138", "#b57a48", "#f0c35e", "#b9bdc9", "#f6f3ec", "#dd6a50", "#ee94b8"];
const CLOTHS = ["#d4463c", "#ec9a22", "#f2c230", "#3a9a5c", "#3f7fc8", "#8a5cc8", "#d0508e", "#f7f5ee"];

/** 色を選ぶパーツの色（選ぶ画面で、色の丸として出す） */
export const LOOK_COLORS: Partial<Record<LookKey, readonly string[]>> = {
  skin: SKINS,
  hairColor: HAIRS,
  hatColor: CLOTHS,
  clothesColor: CLOTHS,
};

const line = { stroke: INK, strokeWidth: 1.8, strokeLinejoin: "round", strokeLinecap: "round" } as const;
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

/** 髪のつや（前髪の上に白をうすく重ねる） */
const shine = <path d="M17.5 17 Q21.5 12 28 11" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity="0.4" />;

/** 髪の後ろ側（頭より後ろに描く） */
const hairBack = (n: number, fill: string): ReactNode => {
  const s = { ...line, fill };
  switch (n) {
    case 4: // ロング
      return <path {...s} d="M7.5 30 C4 4 60 4 56.5 30 C56.5 41 58 49 60.5 56 C54 60 10 60 3.5 56 C6 49 7.5 41 7.5 30 Z" />;
    case 5: // ボブ
      return <path {...s} d="M6.5 28 C4 4 60 4 57.5 28 C58 34 60 38 60.5 43 C61 51 52 53 46 50 H18 C12 53 3 51 3.5 43 C4 38 6 34 6.5 28 Z" />;
    case 6: // ツインテール
      return (
        <>
          <path {...s} d="M11 21 C-1 17 -2 38 4.5 50 C11 47 14 38 14 28 Z" />
          <path {...s} d="M53 21 C65 17 66 38 59.5 50 C53 47 50 38 50 28 Z" />
        </>
      );
    case 7: // おだんご
      return <circle {...s} cx="32" cy="3.5" r="8" />;
    case 8: // くるくる
      return (
        <>
          {[[11, 43], [53, 43], [8, 33], [56, 33], [11, 22], [53, 22]].map(([x, y]) => (
            <circle key={`${x}-${y}`} {...s} cx={x} cy={y} r="6.5" />
          ))}
        </>
      );
    case 10: // ポニーテール
      return <path {...s} d="M46 10 C61 2 69 24 61 47 C54 44 54 30 47 24 Z" />;
    default:
      return null;
  }
};

/** 髪の前側（頭の上に描く） */
const hairFront = (n: number, fill: string): ReactNode => {
  const s = { ...line, fill };
  switch (n) {
    case 1: // ショート
      return (
        <>
          <path {...s} d="M8.5 35 C5 -2 59 -2 55.5 35 C52 33 50 29 49 25 C45 29 39 28.5 35.5 23 C31 29 22 30.5 15.5 27 C14.5 31 12 34 8.5 35 Z" />
          {shine}
        </>
      );
    case 2: // マッシュ
      return (
        <>
          <path {...s} d="M7 37 C1 -4 63 -4 57 37 C53 36 51 32 50.5 27 Q32 31.5 13.5 27 C13 32 11 36 7 37 Z" />
          {shine}
        </>
      );
    case 3: // つんつん
      return (
        <>
          <path {...s} d="M9.5 35 Q8 30 4.5 26 Q8 25.5 9 23 Q8 18 5 14 Q11 15 14 13 Q15 8 14.5 4 Q20 6 23.5 9 Q28 6 31 1.5 Q34 6 36.5 9 Q42 7 46.5 3 Q47 9 49 13 Q54 14 59 13 Q56 18 55 23 Q57 25.5 60 26 Q56 30 54.5 35 Q50 31 48.5 25 Q46 29 42 31 Q39 28 37.5 24 Q34 29 29 31 Q27.5 28 26.5 24 Q22 29 17 30 Q16 28 15.5 25 Q14 31 9.5 35 Z" />
          {shine}
        </>
      );
    case 4: // ロング（ぱっつんの前髪）
      return (
        <>
          <path {...s} d="M7.5 41 C2 -3 62 -3 56.5 41 C52.5 38 50.5 33 50 27 C46.5 29 43 29 40.5 27.5 C37 29.5 33 29.5 30.5 27.5 C27 29.5 23 29.5 20.5 27.5 C18 28.5 16 28 14 27 C13.5 33 11.5 38 7.5 41 Z" />
          {shine}
        </>
      );
    case 5: // ボブ（ななめの前髪）
      return (
        <>
          <path {...s} d="M7 40 C2 -3 62 -3 57 40 C53 37 51 32 50 26 C40 29 28 26 23 18 C21.5 23 18 26.5 14.5 28 C13.5 33 11 37 7 40 Z" />
          {shine}
        </>
      );
    case 6: // ツインテール
      return (
        <>
          <path {...s} d="M9 34 C5 -2 59 -2 55 34 C52 31 50.5 28 49.5 25 C43 27.5 35.5 25 32 18.5 C28.5 25 21 27.5 14.5 25 C13.5 28 12 31 9 34 Z" />
          {shine}
          <circle cx="9.5" cy="21.5" r="3" {...line} fill="#ff9db5" />
          <circle cx="54.5" cy="21.5" r="3" {...line} fill="#ff9db5" />
        </>
      );
    case 7: // おだんご
      return (
        <>
          <path {...s} d="M9 33 C6 -1 58 -1 55 33 C52 30 50 27 49 23.5 C44 28 38 28 32 24.5 C26 28 20 28 15 23.5 C14 27 12 30 9 33 Z" />
          {shine}
        </>
      );
    case 8: // くるくる
      return (
        <>
          <path
            {...s}
            d="M10 34 C4 34 2.5 27 6.5 24.5 C2.5 20 6 13.5 11.5 14 C11 7.5 18.5 4 23 7 C26.5 1.5 36.5 1.5 40.5 7 C45.5 4 53 7.5 52.5 14 C58 13.5 61.5 20 57.5 24.5 C61.5 27 60 34 54 34 C50.5 33.5 49 30.5 49.5 27.5 C46 30 41.5 29 40 26 C38 29.5 32.5 30 30 26.5 C27.5 30 21.5 30 19.5 26.5 C18 28 16.5 28.5 14.5 28 C15 31 13.5 33.5 10 34 Z"
          />
          <path {...stroke} strokeWidth={1.4} opacity="0.45" d="M22 20 C18.5 20 18.5 15 22 15 M42 20 C45.5 20 45.5 15 42 15 M29 13.5 C29 10 35 10 35 13.5" />
        </>
      );
    case 9: // 七三
      return (
        <>
          <path {...s} d="M9 33 C5 -2 59 -2 55 33 C52.5 31 50.5 28 49.5 24.5 C39 27.5 26 23.5 21.5 14 C21.5 20 17.5 24.5 14 26 C13 29 11.5 31.5 9 33 Z" />
          <path d="M31 11.5 Q38 11 43.5 15" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity="0.4" />
        </>
      );
    case 10: // ポニーテール
      return (
        <>
          <path {...s} d="M9 34 C5 -2 59 -2 55 34 C51 31 48 27 46 22 C40 28 26 30 15 26 C14 29.5 12 32.5 9 34 Z" />
          {shine}
        </>
      );
    case 11: // 横だけ
      return (
        <>
          <path {...s} d="M13 21 C8 19.5 5 24 7 27 C3.5 29 4 34 7 35 C6 39 10 41.5 12.5 39.5 C14.5 34 15 27 13 21 Z" />
          <path {...s} d="M51 21 C56 19.5 59 24 57 27 C60.5 29 60 34 57 35 C58 39 54 41.5 51.5 39.5 C49.5 34 49 27 51 21 Z" />
        </>
      );
    default:
      return null;
  }
};

/** 目の中心（顔の下の方に、離して置く） */
const LEFT = 21.5;
const RIGHT = 42.5;
const both = (f: (x: number) => ReactNode) => (
  <>
    {f(LEFT)}
    {f(RIGHT)}
  </>
);
/** つぶらな目。光を左上に入れる */
const eye = (x: number, rx: number, ry: number) => (
  <g>
    <ellipse cx={x} cy="35.5" rx={rx} ry={ry} fill={INK} />
    <circle cx={x - rx * 0.3} cy={35.5 - ry * 0.4} r={rx * 0.4} fill="#fff" />
  </g>
);
const EYES: ReactNode[] = [
  both((x) => eye(x, 3, 3.7)),
  // ぱっちり
  both((x) => (
    <g>
      {eye(x, 4.1, 5.1)}
      <circle cx={x + 1.5} cy="38" r="0.9" fill="#fff" />
    </g>
  )),
  // にこにこ
  both((x) => <path {...stroke} strokeWidth={2.4} d={`M${x - 4} 37 Q${x} 31 ${x + 4} 37`} />),
  // ねむい
  both((x) => <path {...stroke} strokeWidth={2.4} d={`M${x - 4} 35 Q${x} 39.5 ${x + 4} 35`} />),
  // ウインク
  <>
    {eye(LEFT, 3.6, 4.5)}
    <path {...stroke} strokeWidth={2.4} d="M46 32.5 L39.5 35.8 L46 38.5" />
  </>,
  // まんまる（きらきらの瞳）
  both((x) => (
    <g>
      <circle cx={x} cy="35.5" r="5.2" fill={INK} />
      <path d={`M${x - 3.6} 37 A3.9 3.9 0 0 0 ${x + 3.6} 37 Q${x} 38.4 ${x - 3.6} 37 Z`} fill="#6f93d6" />
      <circle cx={x - 1.4} cy="33.5" r="1.9" fill="#fff" />
      <circle cx={x + 2.1} cy="35.3" r="0.9" fill="#fff" />
    </g>
  )),
  // きりっ
  <>
    {eye(LEFT, 3, 3.7)}
    {eye(RIGHT, 3, 3.7)}
    <path {...stroke} strokeWidth={2.2} d="M17 28.8 L24.5 30.6 M47 28.8 L39.5 30.6" />
  </>,
  // まつげ
  both((x) => (
    <g>
      {eye(x, 3.5, 4.4)}
      <path {...stroke} strokeWidth={1.7} d={x < 32 ? "M18.6 33 L15.6 31.6 M19.9 31.4 L18 29" : "M45.4 33 L48.4 31.6 M44.1 31.4 L46 29"} />
    </g>
  )),
];

const MOUTHS: ReactNode[] = [
  <path key="m" {...stroke} d="M28.8 41 Q32 44.6 35.2 41" />,
  // 大きく笑う
  <g key="m">
    <path {...line} strokeWidth={1.6} fill="#c24a4a" d="M27.3 40.3 H36.7 C37 48.6 27 48.6 27.3 40.3 Z" />
    <path d="M29.6 45.2 Q32 43 34.4 45.2 Q32 47 29.6 45.2 Z" fill="#ff9aa2" />
  </g>,
  // まっすぐ
  <path key="m" {...stroke} d="M29.5 42 H34.5" />,
  // お
  <ellipse key="m" cx="32" cy="42.5" rx="2.1" ry="2.6" fill="#c24a4a" stroke={INK} strokeWidth="1.6" />,
  // ω
  <path key="m" {...stroke} d="M27 40.8 Q29.3 44.4 32 41 Q34.7 44.4 37 40.8" />,
  // ぺろっ
  <g key="m">
    <path d="M31.5 42.4 H36 V44.4 A2.2 2.2 0 0 1 31.5 44.4 Z" fill="#ff8fa0" stroke={INK} strokeWidth="1.4" />
    <path {...stroke} d="M28 41 Q32 44 36.8 41" />
  </g>,
  // への字
  <path key="m" {...stroke} d="M29 43.4 Q32 40.4 35 43.4" />,
  // にやり
  <path key="m" {...stroke} d="M29 42 Q34 44.2 36.4 40" />,
];

/** ほっぺの赤み（だれにもうっすら付ける。顔の飾りの「ほっぺ」は濃く大きく） */
const cheeks = (strong: boolean) => (
  <g fill="#ff7f8c" opacity={strong ? 0.85 : 0.42}>
    <ellipse cx="16" cy="42" rx={strong ? 4.2 : 3.6} ry={strong ? 3 : 2.3} />
    <ellipse cx="48" cy="42" rx={strong ? 4.2 : 3.6} ry={strong ? 3 : 2.3} />
  </g>
);

const deco = (n: number, hair: string): ReactNode => {
  switch (n) {
    case 1: // ほっぺ
      return <path d="M14.6 42.8 L15.6 40.8 M17 42.8 L18 40.8 M46 42.8 L47 40.8 M48.4 42.8 L49.4 40.8" stroke="#fff" strokeWidth="1" strokeLinecap="round" opacity="0.9" />;
    case 2: // そばかす
      return (
        <g fill="#a65f3a">
          {[[14, 41], [17, 42.5], [19.8, 41.3], [50, 41], [47, 42.5], [44.2, 41.3]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="0.9" />
          ))}
        </g>
      );
    case 3: // ほくろ
      return <circle cx="39.5" cy="44.5" r="1.1" fill={INK} />;
    case 4: // 口ひげ
      return <path {...line} strokeWidth={1.4} fill={hair} d="M32 38.4 C28.5 36.4 25 38 22.8 41.4 C26 42.4 30 42 32 40.4 C34 42 38 42.4 41.2 41.4 C39 38 35.5 36.4 32 38.4 Z" />;
    case 5: // ばんそうこう
      return (
        <g transform="rotate(-20 16.5 43)">
          <rect x="12" y="41" width="9" height="4.2" rx="2.1" fill="#f8dfae" stroke={INK} strokeWidth="1.2" />
          <path d="M15.4 41.6 V44.6 M17.6 41.6 V44.6" stroke={INK} strokeWidth="0.8" />
        </g>
      );
    default:
      return null;
  }
};

const GLASSES: ReactNode[] = [
  null,
  <g key="g" {...stroke}>
    <circle cx="21.5" cy="35.5" r="7.3" fill="#ffffff1c" />
    <circle cx="42.5" cy="35.5" r="7.3" fill="#ffffff1c" />
    <path d="M28.8 35 Q32 33 35.2 35 M14.2 34.5 L11 33.5 M49.8 34.5 L53 33.5" />
  </g>,
  <g key="g" {...stroke}>
    <rect x="14.2" y="29.5" width="14.6" height="12" rx="3.5" fill="#ffffff1c" />
    <rect x="35.2" y="29.5" width="14.6" height="12" rx="3.5" fill="#ffffff1c" />
    <path d="M28.8 34.5 H35.2 M14.2 34 L11 33.5 M49.8 34 L53 33.5" />
  </g>,
  // サングラス
  <g key="g">
    <path {...line} fill={INK} d="M12.5 31 H51.5 L50.5 35 C49.5 42.5 36 42.5 34.5 34.5 H29.5 C28 42.5 14.5 42.5 13.5 35 Z" />
    <path d="M17.5 33.8 L22 33.8 M38.5 33.8 L43 33.8" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
  </g>,
];

const hat = (n: number, fill: string): ReactNode => {
  const s = { ...line, fill };
  switch (n) {
    case 1: // 野球帽
      return (
        <>
          <path {...s} d="M8.5 24 C7 -3 57 -3 55.5 24 Z" />
          <path {...s} d="M27 21 C41 17.5 57 19 62 25.5 C53 28.5 37 28 27 25.5 Z" />
          <circle cx="32" cy="4" r="2" {...line} fill={fill} />
          <path d="M16 15 Q19 9 25 7.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.45" />
        </>
      );
    case 2: // ニット帽
      return (
        <>
          <path {...s} d="M9 22 C8 1 56 1 55 22 Z" />
          <circle cx="32" cy="6" r="5" {...line} fill="#fff" />
          <rect x="6.5" y="18.5" width="51" height="8" rx="4" {...line} fill="#fff" />
          <path d="M16 20.8 V24.2 M24 20.8 V24.2 M32 20.8 V24.2 M40 20.8 V24.2 M48 20.8 V24.2" stroke={INK} strokeWidth="1.2" strokeLinecap="round" opacity="0.3" />
        </>
      );
    case 3: // 麦わら帽子
      return (
        <>
          <ellipse cx="32" cy="22" rx="30" ry="5.5" {...line} fill="#f7dc98" />
          <path {...line} fill="#f7dc98" d="M14.5 21 C14 -1 50 -1 49.5 21 Z" />
          <path {...line} strokeWidth={1.4} fill={fill} d="M14.8 16 Q32 19.5 49.2 16 L49.5 21 Q32 25 14.5 21 Z" />
        </>
      );
    case 4: // リボン
      return (
        <g transform="translate(46.5 13) rotate(24)">
          <path {...s} d="M0 0 C-4 -8 -11 -8 -11 -5 V5 C-11 8 -4 8 0 0 Z M0 0 C4 -8 11 -8 11 -5 V5 C11 8 4 8 0 0 Z" />
          <circle {...s} r="3.2" />
        </g>
      );
    case 5: // 王冠
      return (
        <>
          <path {...line} fill="#f8ce45" d="M16 20 L13.5 6.5 Q19 11.5 23.5 12 Q29 8.5 32 2.5 Q35 8.5 40.5 12 Q45 11.5 50.5 6.5 L48 20 Q32 24 16 20 Z" />
          <circle cx="32" cy="16" r="2.8" fill={fill} stroke={INK} strokeWidth="1.2" />
          <circle cx="22.5" cy="16.3" r="1.4" fill="#fff" />
          <circle cx="41.5" cy="16.3" r="1.4" fill="#fff" />
        </>
      );
    case 6: // とんがり帽子
      return (
        <>
          <path {...s} d="M18 19 Q27 10 32 2 Q37 10 46 19 Q32 24.5 18 19 Z" />
          <circle cx="27" cy="17" r="1.8" fill="#fff" />
          <circle cx="36.5" cy="18" r="1.8" fill="#fff" />
          <circle cx="32.5" cy="11.5" r="1.6" fill="#fff" />
          <circle cx="32" cy="3.5" r="2.8" {...line} strokeWidth={1.4} fill="#fff" />
        </>
      );
    case 7: // シルクハット
      return (
        <>
          <path {...line} fill="#56617f" d="M17.5 20 L15.5 4.5 Q32 1 48.5 4.5 L46.5 20 Z" />
          <path {...line} strokeWidth={1.4} fill={fill} d="M16.8 14 Q32 17 47.2 14 L46.5 20 H17.5 Z" />
          <rect x="7.5" y="18.5" width="49" height="5" rx="2.5" {...line} fill="#56617f" />
        </>
      );
    default:
      return null;
  }
};

const BODY = "M11 66 C11 55 18 50.5 26 49 H38 C46 50.5 53 55 53 66 Z";
const clothes = (n: number, fill: string, skin: string): ReactNode => {
  const body = <path {...line} fill={fill} d={BODY} />;
  const neck = <path {...line} fill={skin} d="M25 49 C25 57 39 57 39 49 Z" />;
  const mark = fill === "#f7f5ee" ? "#3f7fc8" : "#fff";
  switch (n) {
    case 1: // えり付き
      return (
        <>
          {body}
          {neck}
          <path {...line} fill="#fff" d="M24 49 L32 56 L25 61.5 L18 52 Z M40 49 L32 56 L39 61.5 L46 52 Z" />
        </>
      );
    case 2: // ボーダー
      return (
        <>
          {body}
          <path d="M13 58.5 H51" stroke={mark} strokeWidth="3" />
          <path d={BODY} {...stroke} />
          {neck}
        </>
      );
    case 3: // パーカー
      return (
        <>
          {body}
          <path {...line} fill={fill} d="M16 51 C18 63 46 63 48 51 L40 47 H24 Z" />
          {neck}
          <path d="M28 58.5 V63 M36 58.5 V63" stroke={mark} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 4: // オーバーオール
      return (
        <>
          <path {...line} fill="#fff" d={BODY} />
          {neck}
          <path {...line} fill={fill} d="M17 51 L22 50 L24.5 58 H39.5 L42 50 L47 51 V66 H17 Z" />
        </>
      );
    case 5: // ネクタイ
      return (
        <>
          <path {...line} fill="#fff" d={BODY} />
          {neck}
          <path {...line} strokeWidth={1.6} fill={fill} d="M29 54 H35 L34 57.5 L36.5 66 H27.5 L30 57.5 Z" />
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
      {/* 髪型や帽子が切れず、背景（その人の色）も見えるよう、下の端を軸に少し縮める */}
      <g transform="translate(3.2 6.4) scale(0.9)">
        {hairBack(hatNo > 0 && hatNo !== 4 && at("hair") === 7 ? 0 : at("hair"), hair)}
        {clothes(at("clothes"), CLOTHS[at("clothesColor")], skin)}
        <circle cx="10.5" cy="36.5" r="3.6" {...line} fill={skin} />
        <circle cx="53.5" cy="36.5" r="3.6" {...line} fill={skin} />
        <path {...line} fill={skin} d="M10.5 34 C10.5 17 19 9.5 32 9.5 C45 9.5 53.5 17 53.5 34 C53.5 46 44 51 32 51 C20 51 10.5 46 10.5 34 Z" />
        {cheeks(at("deco") === 1)}
        {MOUTHS[at("mouth")]}
        {deco(at("deco"), hair)}
        {hairFront(at("hair"), hair)}
        {EYES[at("eyes")]}
        {GLASSES[at("glasses")]}
        {hat(hatNo, CLOTHS[at("hatColor")])}
      </g>
    </svg>
  );
}

/** CPU の顔（ロボット） */
export function CpuAvatar({ color }: { color: string }) {
  return (
    <svg className="avatar" viewBox="0 0 64 64" style={{ background: color }} aria-hidden>
      <path {...line} fill="#aab4c6" d="M15 66 C15 56 20 51 27 50 H37 C44 51 49 56 49 66 Z" />
      <path {...stroke} d="M32 15 V8" />
      <circle cx="32" cy="7" r="3.8" {...line} fill="#f8ce45" />
      <rect x="5.5" y="28" width="8" height="13" rx="4" {...line} fill="#8f9bb2" />
      <rect x="50.5" y="28" width="8" height="13" rx="4" {...line} fill="#8f9bb2" />
      <rect x="10" y="14" width="44" height="37" rx="15" {...line} fill="#e8edf5" />
      <path d="M17.5 23 Q20 18.5 25.5 18" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      {EYES[1]}
      {cheeks(false)}
      {MOUTHS[0]}
    </svg>
  );
}

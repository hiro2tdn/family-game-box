const INK = "#26324f";
const GREEN = "#3a9a5c";
const RED = "#d4463c";

/** 竹の棒：真ん中の x・y、傾き、色 */
type Stick = [x: number, y: number, turn?: number, red?: boolean];
/** 棒の長さ（牌の絵は 40×54。左上のすみに数字が入る） */
const STICKS: Record<number, { len: number; list: Stick[] }> = {
  2: { len: 17, list: [[20, 17], [20, 38]] },
  3: { len: 17, list: [[20, 17], [12, 38], [28, 38]] },
  4: { len: 17, list: [[13, 18], [28, 18], [13, 39], [28, 39]] },
  5: { len: 15, list: [[12, 20], [29, 14], [20.5, 28, 0, true], [12, 41], [29, 41]] },
  6: { len: 17, list: [[11, 20], [20.5, 20], [30, 20], [11, 40], [20.5, 40], [30, 40]] },
  7: { len: 12, list: [[20.5, 11, 0, true], [11, 27], [20.5, 27], [30, 27], [11, 43], [20.5, 43], [30, 43]] },
  8: { len: 15, list: [[10, 21], [17, 20, -35], [24, 20, 35], [31, 21], [10, 41], [17, 42, 35], [24, 42, -35], [31, 41]] },
  9: { len: 11, list: [16, 30, 44].flatMap((y): Stick[] => [[11, y], [20.5, y, 0, true], [30, y]]) },
};

function Bamboo({ x, y, turn = 0, red, len }: { x: number; y: number; turn?: number; red?: boolean; len: number }) {
  const h = len / 2;
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <rect x="-2.6" y={-h} width="5.2" height={len} rx="2.4" fill={red ? RED : GREEN} stroke={INK} strokeWidth="1.1" />
      <path d={`M-3.2 0 H3.2`} stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
      <path d={`M-0.9 ${-h + 2.4} V-2`} stroke="#fff" strokeWidth="1" strokeLinecap="round" opacity="0.55" />
    </g>
  );
}

/** 1 は、竹の枝にとまった小鳥 */
function Bird() {
  return (
    <g stroke={INK} strokeLinejoin="round" strokeLinecap="round">
      <path d="M6 46 H34" strokeWidth="5.4" />
      <path d="M6 46 H34" stroke={GREEN} strokeWidth="3.2" />
      <path d="M20 43.6 V48.4" strokeWidth="1.2" />
      <path d="M12 33 L4 41 L8 42 L16 38 Z" fill={RED} strokeWidth="1.3" />
      <path d="M18 41 V44 M23 41 V44" strokeWidth="1.5" />
      <path d="M10 31 C11 22 17 21 20 18 C22 12 32 13 32 20 C33 31 29 41 20 41 C14 41 10 37 10 31 Z" fill={GREEN} strokeWidth="1.5" />
      <path d="M31 25 C32 33 28 39.5 21 40 C26 36 25 28 31 25 Z" fill="#fff" stroke="none" />
      <path d="M13 31 C17 27 22 28 23 31 C21 36 16 37 13 31 Z" fill="#2a9fa8" strokeWidth="1.2" />
      <path d="M32 18.5 L37 20.5 L32 22 Z" fill="#f2c230" strokeWidth="1.2" />
      <circle cx="27.5" cy="18.5" r="1.5" fill={INK} stroke="none" />
    </g>
  );
}

/** 竹の牌の絵（1〜9）。それ以外の数は、裏向き */
export function TileArt({ tile }: { tile: number }) {
  const art = STICKS[tile];
  const face = tile >= 1 && tile <= 9;
  return (
    <svg className="bm-tile" viewBox="0 0 40 54" role="img" aria-label={face ? `竹の${tile}` : "裏向きの牌"}>
      <rect x="1" y="1" width="38" height="52" rx="5.5" fill={GREEN} stroke={INK} strokeWidth="1.6" />
      {face ? (
        <>
          <rect x="1.8" y="1.8" width="36.4" height="47.6" rx="4.8" fill="#fffdf4" />
          <g transform="translate(1.6 0) translate(20 27) scale(0.88) translate(-20 -27)">
            {tile === 1 ? <Bird /> : art.list.map(([x, y, turn, red], i) => <Bamboo key={i} x={x} y={y} turn={turn} red={red} len={art.len} />)}
          </g>
          <text x="3" y="13.5" fontSize="13.8" stroke="#fffdf4" strokeWidth="2.4" paintOrder="stroke" fontWeight="700" fill={INK}>
            {tile}
          </text>
        </>
      ) : (
        <rect x="4" y="4" width="32" height="42" rx="3.5" fill="#fff" opacity="0.18" />
      )}
    </svg>
  );
}

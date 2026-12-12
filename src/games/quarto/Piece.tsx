/** 特徴並べのコマ（番号の4つのビットで見た目が決まる） */
export function QuartoPiece({ id, size = 40 }: { id: number; size?: number }) {
  const color = id & 1 ? "#3f7fc8" : "#d4463c";
  const tall = (id & 2) !== 0;
  const round = (id & 4) !== 0;
  const hole = (id & 8) !== 0;
  const h = tall ? 34 : 20;
  const y = 44 - h;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-label={`${id & 1 ? "青" : "赤"}・${tall ? "高い" : "低い"}・${round ? "まる" : "しかく"}・${hole ? "あなあり" : "あななし"}`}>
      {round ? <rect x="9" y={y} width="30" height={h} rx="15" fill={color} stroke="#26324f" strokeWidth="2.5" /> : <rect x="9" y={y} width="30" height={h} rx="3" fill={color} stroke="#26324f" strokeWidth="2.5" />}
      {/* 光と影（左から光が当たる柱に見せる） */}
      <rect x="10.25" y={y + 1.25} width="27.5" height={h - 2.5} rx={round ? 13.75 : 2} fill="url(#g-cyl)" />
      {hole && <circle cx="24" cy={y + 9} r="5.5" fill="#f3efe2" stroke="#26324f" strokeWidth="2" />}
    </svg>
  );
}

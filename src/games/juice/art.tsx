/**
 * ジュースつぎの絵（すべてオリジナル）：ピッチャーに付ける果物のしるし。
 * kind は rules.ts の JUICES の順（0 オレンジ・1 ぶどう・2 りんご・3 いちご）。(x, y) が真ん中、幅は 16 くらい
 */
export function FruitArt({ kind, x, y }: { kind: number; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="var(--ink)" strokeWidth="1.2" strokeLinejoin="round">
      {kind === 0 && (
        <>
          <circle r="7" cy="1" fill="#f59a23" />
          <circle r="0.9" cx="-2.5" cy="-1" fill="#ffd08a" stroke="none" />
          <path d="M0 -6 q4 -4 7 -2 q-3 3 -7 2 z" fill="#5cb85c" />
        </>
      )}
      {kind === 1 && (
        <>
          {[
            [-4, -3],
            [0, -3],
            [4, -3],
            [-2, 1],
            [2, 1],
            [0, 5],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="2.6" fill="#8a4fc4" />
          ))}
          <path d="M0 -6 v-3 M0 -8 q3 -2 5 0" fill="none" stroke="#5a7a2a" strokeWidth="1.4" />
        </>
      )}
      {kind === 2 && (
        <>
          <path d="M0 -3 C-4 -7 -9 -4 -8 1 C-7 6 -3 9 0 7 C3 9 7 6 8 1 C9 -4 4 -7 0 -3 Z" fill="#e9473f" />
          <path d="M0 -3 v-4" fill="none" stroke="#6b4423" strokeWidth="1.6" />
          <path d="M1 -6 q4 -3 6 0 q-3 2 -6 0 z" fill="#5cb85c" />
        </>
      )}
      {kind === 3 && (
        <>
          <path d="M-7 -3 C-7 -7 7 -7 7 -3 C7 3 2 8 0 9 C-2 8 -7 3 -7 -3 Z" fill="#ec4a5e" />
          {[
            [-3, -2],
            [2, -2],
            [0, 2],
            [-3, 3],
            [3, 3],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="0.7" fill="#ffe08a" stroke="none" />
          ))}
          <path d="M-5 -5 l2 -3 l2 2 l1 -3 l1 3 l2 -2 l2 3 z" fill="#5cb85c" />
        </>
      )}
    </g>
  );
}

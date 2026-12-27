/** タワーバトルの絵（全部オリジナルの SVG）。どれも 1マス = 10×10 の中に、真ん中が (0, 0) になるように描く */
const INK = "#26324f";
const line = { stroke: INK, strokeWidth: 0.6, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** 塔。level は強さ（0〜2。下の台の星の数） */
export function TowerArt({ kind, level = 0 }: { kind: number; level?: number }) {
  return (
    <g>
      <ellipse cx="0" cy="3.6" rx="3.9" ry="1" fill="rgba(38,50,79,0.22)" />
      {kind === 0 && (
        <>
          <path d="M-2.4 3.6 L-1.9 -1 H1.9 L2.4 3.6Z" fill="#c98f52" {...line} />
          <path d="M-3 -1 L0 -4.4 L3 -1Z" fill="#e0473d" {...line} />
          <path d="M-1.2 -0.2 Q0.9 1 -1.2 2.2 M-1.7 1 H1.3" fill="none" {...line} />
        </>
      )}
      {kind === 1 && (
        <>
          <rect x="-3.2" y="0.8" width="6.4" height="2.8" rx="0.8" fill="#8d97ad" {...line} />
          <g transform="rotate(-32)">
            <rect x="-2" y="-2.2" width="5.6" height="3" rx="1.2" fill="#55607a" {...line} />
            <rect x="2.6" y="-2.5" width="1.3" height="3.6" rx="0.4" fill="#f2b630" {...line} />
          </g>
          <circle cx="-1" cy="1" r="1.3" fill="#c98f52" {...line} />
        </>
      )}
      {kind === 2 && (
        <>
          <path d="M-2.8 3.6 L-2.2 1.6 H2.2 L2.8 3.6Z" fill="#8d97ad" {...line} />
          <path d="M0 -4.4 L2 -1.6 L1.2 1.6 H-1.2 L-2 -1.6Z" fill="#8fdcf5" {...line} />
          <path d="M0 -4.4 V1.6 M-2 -1.6 L0 -0.6 L2 -1.6" fill="none" stroke="#fff" strokeWidth="0.4" />
        </>
      )}
      {kind === 3 && (
        <>
          <path d="M-2.4 3.6 L-1.2 0 H1.2 L2.4 3.6Z" fill="#7a5bb5" {...line} />
          <circle cx="0" cy="-1.8" r="2.4" fill="#ffe27a" {...line} />
          <path d="M0.6 -3.6 L-1.1 -1.5 H0 L-0.6 0 L1.2 -2.1 H0.1Z" fill="#f08a1c" stroke={INK} strokeWidth="0.3" />
        </>
      )}
      {Array.from({ length: level }, (_, i) => (
        <circle key={i} cx={(i - (level - 1) / 2) * 2} cy="4" r="0.8" fill="#ffc21a" stroke={INK} strokeWidth="0.35" />
      ))}
    </g>
  );
}

const eyes = (x: number, y: number, gap = 1.5) => (
  <>
    <circle cx={x - gap / 2} cy={y} r="0.42" fill={INK} />
    <circle cx={x + gap / 2} cy={y} r="0.42" fill={INK} />
  </>
);

/** 敵。0 スライム・1 ハチ・2 カメ・3 ゴーレム */
export function EnemyArt({ kind }: { kind: number }) {
  if (kind === 0)
    return (
      <g>
        <path d="M-2.4 1.9 Q-2.7 -1.8 0 -2.2 Q2.7 -1.8 2.4 1.9 Q0 2.7 -2.4 1.9Z" fill="#6cc65a" {...line} />
        {eyes(0, 0)}
        <path d="M-0.5 1 Q0 1.4 0.5 1" fill="none" stroke={INK} strokeWidth="0.35" strokeLinecap="round" />
      </g>
    );
  if (kind === 1)
    return (
      <g>
        <ellipse cx="-0.9" cy="-1.5" rx="0.9" ry="1.4" fill="#e6f4ff" {...line} strokeWidth="0.4" transform="rotate(-20 -0.9 -1.5)" />
        <ellipse cx="0.7" cy="-1.5" rx="0.9" ry="1.4" fill="#e6f4ff" {...line} strokeWidth="0.4" transform="rotate(20 0.7 -1.5)" />
        <ellipse cx="0" cy="0.3" rx="2.1" ry="1.5" fill="#ffc21a" {...line} />
        <path d="M-0.7 -1 V1.6 M-1.5 -0.7 V1.3" stroke={INK} strokeWidth="0.55" />
        {eyes(1.1, 0.1, 0.8)}
      </g>
    );
  if (kind === 2)
    return (
      <g>
        <circle cx="2.7" cy="0.7" r="1.1" fill="#b8d98a" {...line} />
        <rect x="-2" y="1.3" width="1.3" height="1.4" rx="0.5" fill="#b8d98a" {...line} />
        <rect x="0.7" y="1.3" width="1.3" height="1.4" rx="0.5" fill="#b8d98a" {...line} />
        <path d="M-2.8 1.6 Q-2.6 -2.4 0 -2.4 Q2.6 -2.4 2.6 1.6Z" fill="#3a8f6a" {...line} />
        <path d="M-1.2 1.4 L-0.8 -0.8 H0.8 L1.1 1.4 M-0.8 -0.8 L-1.4 -1.9 M0.8 -0.8 L1.4 -1.9" fill="none" stroke="#bfe6c9" strokeWidth="0.4" />
        <circle cx="3" cy="0.5" r="0.3" fill={INK} />
      </g>
    );
  return (
    <g>
      <rect x="-4" y="-1.4" width="1.7" height="3.8" rx="0.7" fill="#9a8878" {...line} />
      <rect x="2.3" y="-1.4" width="1.7" height="3.8" rx="0.7" fill="#9a8878" {...line} />
      <rect x="-2.2" y="2" width="1.8" height="1.9" rx="0.5" fill="#857466" {...line} />
      <rect x="0.4" y="2" width="1.8" height="1.9" rx="0.5" fill="#857466" {...line} />
      <path d="M-2.8 2.4 V-1.6 L-1.6 -3.8 H1.6 L2.8 -1.6 V2.4Z" fill="#b5a391" {...line} />
      <circle cx="-1" cy="-1.5" r="0.55" fill="#e0473d" />
      <circle cx="1" cy="-1.5" r="0.55" fill="#e0473d" />
      <path d="M-1 0.2 H1 M-2 1.2 L-1.2 0.6" stroke={INK} strokeWidth="0.45" strokeLinecap="round" />
    </g>
  );
}

/** お城（守るところ） */
export function CastleArt({ color }: { color: string }) {
  return (
    <g>
      <path d="M-4 4 V-1.6 H-2.6 V-0.6 H-1.2 V-1.6 H1.2 V-0.6 H2.6 V-1.6 H4 V4Z" fill="#f4ead6" {...line} />
      <path d="M-1.1 4 V2.2 Q0 0.9 1.1 2.2 V4Z" fill="#8a5a34" {...line} />
      <path d="M0 -1.2 V-4.4 L2.6 -3.5 L0 -2.6" fill={color} {...line} />
    </g>
  );
}

export function HeartIcon() {
  return (
    <svg viewBox="-5 -5 10 10" className="tw-icon" aria-hidden="true">
      <path d="M0 3.9 C-5.6 0 -3.6 -4 -1.4 -3.6 Q-0.4 -3.4 0 -2.2 Q0.4 -3.4 1.4 -3.6 C3.6 -4 5.6 0 0 3.9Z" fill="#e0473d" stroke={INK} strokeWidth="0.9" strokeLinejoin="round" />
    </svg>
  );
}
export function CoinIcon() {
  return (
    <svg viewBox="-5 -5 10 10" className="tw-icon" aria-hidden="true">
      <circle r="4" fill="#ffc21a" stroke={INK} strokeWidth="0.9" />
      <circle r="2.3" fill="none" stroke="#b87a00" strokeWidth="0.8" />
    </svg>
  );
}

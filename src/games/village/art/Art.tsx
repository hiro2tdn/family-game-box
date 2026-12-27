import { AIR_BOMB, AIRGUN, ARCHER_TOWER, BOMB_TRAP, CANNON, CASTLE, dirOf, isSweeper, MORTAR, WALL, WIZARD_TOWER } from "../village";
import { ARCHER, BALLOON, BARBARIAN, BAT, DRAGON, FREEZE, GIANT, HEAL, LIGHTNING, MINER } from "../battle";

/** 村攻めバトルの絵（全部オリジナルの SVG）。どれも 1マス = 10×10 の中に、真ん中が (0, 0) になるように描く */
const INK = "#26324f";
const line = { stroke: INK, strokeWidth: 0.6, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** 村に置くもの（壁・施設・城・罠）。color は城の旗の色 */
export function ItemArt({ kind, color = "#e0473d" }: { kind: number; color?: string }) {
  if (kind === CASTLE) return <CastleArt color={color} />;
  if (kind === WALL)
    return (
      <g>
        <rect x="-4.5" y="-3.4" width="9" height="7.2" rx="0.8" fill="#d8b98c" {...line} />
        <path d="M-4.5 -1 H4.5 M-4.5 1.4 H4.5 M-1 -3.4 V-1 M2 -1 V1.4 M-2.4 -1 V1.4 M0.4 1.4 V3.8" stroke={INK} strokeWidth="0.45" />
      </g>
    );
  return (
    <g>
      <ellipse cx="0" cy="3.6" rx="3.9" ry="1" fill="rgba(38,50,79,0.22)" />
      {kind === ARCHER_TOWER && (
        <>
          <path d="M-2.4 3.6 L-1.9 -1 H1.9 L2.4 3.6Z" fill="#c98f52" {...line} />
          <path d="M-3 -1 L0 -4.4 L3 -1Z" fill="#e0473d" {...line} />
          <path d="M-1.2 -0.2 Q0.9 1 -1.2 2.2 M-1.7 1 H1.3" fill="none" {...line} />
        </>
      )}
      {kind === CANNON && (
        <>
          <rect x="-3.2" y="0.8" width="6.4" height="2.8" rx="0.8" fill="#8d97ad" {...line} />
          <g transform="rotate(-32)">
            <rect x="-2" y="-2.2" width="5.6" height="3" rx="1.2" fill="#55607a" {...line} />
            <rect x="2.6" y="-2.5" width="1.3" height="3.6" rx="0.4" fill="#f2b630" {...line} />
          </g>
          <circle cx="-1" cy="1" r="1.3" fill="#c98f52" {...line} />
        </>
      )}
      {kind === MORTAR && (
        <>
          <path d="M-3.4 3.6 L-2.8 -0.2 H2.8 L3.4 3.6Z" fill="#7d8a5a" {...line} />
          <ellipse cx="0" cy="-0.6" rx="3" ry="1.5" fill="#a9b67e" {...line} />
          <ellipse cx="0" cy="-0.7" rx="1.8" ry="0.8" fill={INK} />
          <circle cx="0" cy="-2.6" r="1.4" fill="#55607a" {...line} />
        </>
      )}
      {kind === AIRGUN && (
        <>
          <rect x="-2.8" y="1" width="5.6" height="2.6" rx="0.8" fill="#8d97ad" {...line} />
          <path d="M-1.9 1.4 V-3 L-1.1 -4.3 L-0.3 -3 V1.4Z M0.3 1.4 V-3 L1.1 -4.3 L1.9 -3 V1.4Z" fill="#e97fa6" {...line} />
        </>
      )}
      {kind === WIZARD_TOWER && (
        <>
          <path d="M-2.2 3.6 L-1.7 -0.4 H1.7 L2.2 3.6Z" fill="#8d97ad" {...line} />
          <path d="M-0.7 3.6 V2.2 Q0 1.3 0.7 2.2 V3.6Z" fill="#26324f" />
          <rect x="-2.5" y="-1.1" width="5" height="1.3" rx="0.4" fill="#aeb8cc" {...line} />
          <path d="M0 -4.9 L1.6 -3 L0 -1.1 L-1.6 -3Z" fill="#9b6bf0" {...line} />
          <path d="M-0.5 -3.4 L0.1 -4.1" stroke="#fff" strokeWidth="0.5" strokeLinecap="round" />
        </>
      )}
      {isSweeper(kind) && (
        <g transform={`rotate(${dirOf(kind) * 90})`}>
          <circle cx="0" cy="1.4" r="2.6" fill="#8d97ad" {...line} />
          <path d="M-1.3 1.8 L-3 -2.6 H3 L1.3 1.8Z" fill="#7fd1c7" {...line} />
          <rect x="-3.5" y="-3.4" width="7" height="1.4" rx="0.6" fill="#fff" {...line} />
          <path d="M-1.8 -4.7 V-4.2 M0 -4.9 V-4.2 M1.8 -4.7 V-4.2" fill="none" stroke="#3aa0e0" strokeWidth="0.7" strokeLinecap="round" />
        </g>
      )}
      {kind === BOMB_TRAP && (
        <>
          <circle cx="-0.2" cy="1" r="2.8" fill="#3f4a66" {...line} />
          <path d="M-1.8 0 Q-1.4 -0.9 -0.5 -1" fill="none" stroke="#fff" strokeWidth="0.6" strokeLinecap="round" />
          <path d="M1.4 -1.3 Q2 -3 3 -2.6" fill="none" {...line} />
          <circle cx="3.2" cy="-2.7" r="0.8" fill="#ffc21a" {...line} strokeWidth="0.35" />
        </>
      )}
      {kind === AIR_BOMB && (
        <>
          <path d="M-1.4 3.2 L-0.7 0.8 M1.4 3.2 L0.7 0.8" {...line} />
          <circle cx="0" cy="-1.4" r="2.6" fill="#e0473d" {...line} />
          <path d="M-2.6 -1.4 H2.6" stroke="#fff" strokeWidth="0.9" />
          <circle cx="0" cy="-1.4" r="2.6" fill="none" {...line} />
          <rect x="-1" y="0.8" width="2" height="1" rx="0.3" fill="#c98f52" {...line} />
        </>
      )}
    </g>
  );
}

const eyes = (x: number, y: number, gap = 1.5) => (
  <>
    <circle cx={x - gap / 2} cy={y} r="0.42" fill={INK} />
    <circle cx={x + gap / 2} cy={y} r="0.42" fill={INK} />
  </>
);

/** 部隊と魔法。under は、地下を進んでいるモグラ（土の山だけ見える） */
export function UnitArt({ kind, under }: { kind: number; under?: boolean }) {
  if (under)
    return (
      <g>
        <path d="M-2.8 1.8 Q-1.6 -1.2 0 -1.4 Q1.6 -1.2 2.8 1.8Z" fill="#9b6b41" {...line} />
        <path d="M-1.2 0.6 L-0.8 0 M0.8 0.8 L1.2 0.2" stroke={INK} strokeWidth="0.4" strokeLinecap="round" />
      </g>
    );
  if (kind === BARBARIAN)
    return (
      <g>
        <path d="M2.4 1.6 L3.6 -3.2" stroke="#cfd6e4" strokeWidth="1" strokeLinecap="round" />
        <path d="M1.6 1 L3.4 1.5" {...line} />
        <rect x="-1.9" y="0.2" width="3.8" height="3" rx="1.1" fill="#4f7fd0" {...line} />
        <circle cx="0" cy="-1.3" r="2" fill="#f6d3ae" {...line} />
        <path d="M-2.1 -1.5 Q-1.9 -3.7 0 -3.7 Q1.9 -3.7 2.1 -1.5Z" fill="#aeb8cc" {...line} />
        {eyes(0, -0.8)}
      </g>
    );
  if (kind === ARCHER)
    return (
      <g>
        <rect x="-1.9" y="0.2" width="3.8" height="3" rx="1.1" fill="#58a55c" {...line} />
        <circle cx="0" cy="-1.3" r="2" fill="#f6d3ae" {...line} />
        <path d="M-2.3 -1.6 Q-1.6 -3.9 0.6 -4 L2.1 -1.6Z" fill="#3a8f4c" {...line} />
        {eyes(0, -0.7)}
        <path d="M2.6 -1.4 Q4.4 0.8 2.6 3 M2.6 -1.4 V3" fill="none" stroke="#8a5a34" strokeWidth="0.6" />
      </g>
    );
  if (kind === MINER)
    return (
      <g>
        <path d="M-2.5 3 V-0.4 Q-2.4 -3.2 0 -3.2 Q2.4 -3.2 2.5 -0.4 V3Z" fill="#7a5a45" {...line} />
        <ellipse cx="0" cy="-0.1" rx="0.9" ry="0.7" fill="#ff9db0" {...line} strokeWidth="0.4" />
        {eyes(0, -1.5, 2)}
        <path d="M-3.4 2.4 L-2.2 0.8 M-3.7 1.4 L-2.2 0.8 M3.4 2.4 L2.2 0.8 M3.7 1.4 L2.2 0.8" stroke="#ffe0c2" strokeWidth="0.7" strokeLinecap="round" />
      </g>
    );
  if (kind === BAT)
    return (
      <g>
        <path d="M-1 -0.4 Q-2.6 -3 -4.8 -1.6 Q-4.2 -0.4 -4.4 1 Q-3.2 0 -2.4 1.4 Q-1.8 0.6 -1 1.2Z" fill="#8a6fc4" {...line} />
        <path d="M1 -0.4 Q2.6 -3 4.8 -1.6 Q4.2 -0.4 4.4 1 Q3.2 0 2.4 1.4 Q1.8 0.6 1 1.2Z" fill="#8a6fc4" {...line} />
        <path d="M-1.6 -1.6 L-1.4 -3 L-0.5 -2.2 H0.5 L1.4 -3 L1.6 -1.6 Q1.9 2 0 2 Q-1.9 2 -1.6 -1.6Z" fill="#6a4fa8" {...line} />
        <circle cx="-0.7" cy="-0.6" r="0.45" fill="#ffe27a" />
        <circle cx="0.7" cy="-0.6" r="0.45" fill="#ffe27a" />
      </g>
    );
  if (kind === BALLOON)
    return (
      <g>
        <path d="M-1.4 0.8 L-1 2.2 M1.4 0.8 L1 2.2" {...line} />
        <path d="M0 -4.8 Q3.4 -4.6 3.2 -1.6 Q2.8 0.2 1.4 1 H-1.4 Q-2.8 0.2 -3.2 -1.6 Q-3.4 -4.6 0 -4.8Z" fill="#e0473d" {...line} />
        <path d="M0 -4.8 Q1.7 -2 0.7 1 H-0.7 Q-1.7 -2 0 -4.8Z" fill="#ffd9a0" {...line} strokeWidth="0.45" />
        <rect x="-1.5" y="2.1" width="3" height="1.8" rx="0.5" fill="#c98f52" {...line} />
      </g>
    );
  if (kind === DRAGON)
    return (
      <g>
        <path d="M-1.4 0 Q-2.6 -3.6 -4.9 -2.8 Q-4.2 -1.6 -4.6 0 Q-3.4 -0.6 -3 0.8 Q-2.2 0 -1.4 1.2Z M1.4 0 Q2.6 -3.6 4.9 -2.8 Q4.2 -1.6 4.6 0 Q3.4 -0.6 3 0.8 Q2.2 0 1.4 1.2Z" fill="#f29a4a" {...line} />
        <path d="M0.8 2.6 Q2.4 4.2 3.6 2.8 L3.2 4 Q1.6 4.8 -0.2 3.4Z" fill="#c8453b" {...line} />
        <ellipse cx="0" cy="1.6" rx="2" ry="2.2" fill="#d9574b" {...line} />
        <ellipse cx="0" cy="2" rx="1.1" ry="1.5" fill="#ffd9a0" />
        <path d="M-1.7 -2.6 L-1.9 -4.6 L-0.7 -3.6 H0.7 L1.9 -4.6 L1.7 -2.6 Q2 -0.2 0 -0.2 Q-2 -0.2 -1.7 -2.6Z" fill="#d9574b" {...line} />
        {eyes(0, -2.3)}
        <path d="M-0.6 -1.1 H-0.5 M0.5 -1.1 H0.6" stroke={INK} strokeWidth="0.45" strokeLinecap="round" />
      </g>
    );
  if (kind === LIGHTNING)
    return (
      <g>
        <path d="M-3.4 -1 Q-4.4 -3.4 -2 -3.6 Q-0.8 -5 1 -4 Q3.4 -4.4 3.6 -2.4 Q4.4 -1 2.8 -0.8 H-2.8Z" fill="#aeb8cc" {...line} />
        <path d="M0.8 -1.8 L-2 1.6 H-0.3 L-1.2 4.4 L2.2 0.6 H0.5 L1.8 -1.8Z" fill="#ffc21a" {...line} />
      </g>
    );
  if (kind === HEAL)
    return (
      <g>
        <path d="M0 3.6 L-3.4 0.2 Q-4.6 -1.6 -3.1 -3 Q-1.4 -4.2 0 -2.2 Q1.4 -4.2 3.1 -3 Q4.6 -1.6 3.4 0.2Z" fill="#f48fb1" {...line} />
        <path d="M0 -1.6 V1.6 M-1.6 0 H1.6" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" />
      </g>
    );
  if (kind === FREEZE)
    return (
      <g>
        <path d="M0 -4 L3.5 -2 V2 L0 4 L-3.5 2 V-2Z" fill="#a9defa" {...line} />
        <path d="M0 -2.4 V2.4 M-2.1 -1.2 L2.1 1.2 M2.1 -1.2 L-2.1 1.2" stroke="#fff" strokeWidth="0.8" strokeLinecap="round" />
      </g>
    );
  if (kind !== GIANT) return null;
  return (
    <g>
      <rect x="-1.9" y="2.4" width="1.6" height="1.9" rx="0.5" fill="#8a5a34" {...line} />
      <rect x="0.3" y="2.4" width="1.6" height="1.9" rx="0.5" fill="#8a5a34" {...line} />
      <path d="M-2.8 -0.6 Q-4.6 0 -4.3 2.2 M2.8 -0.6 Q4.6 0 4.3 2.2" fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" />
      <path d="M-2.8 -0.6 Q-4.6 0 -4.3 2.2 M2.8 -0.6 Q4.6 0 4.3 2.2" fill="none" stroke="#f7c79b" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M-3 -0.8 Q0 -2.2 3 -0.8 L2.5 3 H-2.5Z" fill="#a8703f" {...line} />
      <path d="M-2.7 1.6 H2.7" stroke="#ffc21a" strokeWidth="0.8" />
      <circle cx="0" cy="-2.6" r="2" fill="#f7c79b" {...line} />
      <path d="M-2 -2.9 Q-1.8 -4.8 0 -4.8 Q1.8 -4.8 2 -2.9 Q0 -3.9 -2 -2.9Z" fill="#c8693b" {...line} strokeWidth="0.45" />
      {eyes(0, -2.5)}
      <path d="M-0.6 -1.4 H0.6" stroke={INK} strokeWidth="0.45" strokeLinecap="round" />
    </g>
  );
}

/** こわれたあと */
export const RubbleArt = () => (
  <g>
    <ellipse cx="0" cy="1.6" rx="3.8" ry="1.8" fill="rgba(38,50,79,0.25)" />
    <path d="M-3 2.4 L-2 0.2 L-0.6 1.8 L0.6 -0.4 L1.8 1.6 L3 1 L3.2 2.4Z" fill="#8d8478" {...line} />
  </g>
);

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

export function CoinIcon() {
  return (
    <svg viewBox="-5 -5 10 10" className="vl-icon" aria-hidden="true">
      <circle r="4" fill="#ffc21a" stroke={INK} strokeWidth="0.9" />
      <circle r="2.3" fill="none" stroke="#b87a00" strokeWidth="0.8" />
    </svg>
  );
}

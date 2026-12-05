import { SUITS, type PlayCard } from "../kit/cards";
import "./kit.css";

/**
 * トランプのようなカード1枚（共通の見た目）。card が null なら裏向き。
 * onClick があれば押せる（can で押せることを目立たせる）
 */
export function PlayingCard({
  card,
  can,
  picked,
  small,
  onClick,
  label,
}: {
  card: PlayCard | null;
  can?: boolean;
  picked?: boolean;
  small?: boolean;
  onClick?: () => void;
  label?: string;
}) {
  const cls = "pcard" + (card ? "" : " is-back") + (can ? " can" : "") + (picked ? " is-picked" : "") + (small ? " is-small" : "");
  const suit = card ? SUITS[card.suit % SUITS.length] : null;
  const body = card && suit ? (
    <>
      <span className="pcard-rank">{card.rank}</span>
      <span className="pcard-mark">{suit.mark}</span>
    </>
  ) : null;
  const style = suit ? ({ "--suit": suit.color } as React.CSSProperties) : undefined;
  const name = label ?? (card && suit ? `${suit.name}の${card.rank}` : "うら向きのカード");
  return onClick ? (
    <button type="button" className={cls} style={style} onClick={onClick} disabled={!can} aria-label={name} aria-pressed={picked}>
      {body}
    </button>
  ) : (
    <span className={cls} style={style} role="img" aria-label={name}>
      {body}
    </span>
  );
}

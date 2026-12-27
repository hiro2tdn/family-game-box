import { useState } from "react";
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
  joker,
}: {
  card: PlayCard | null;
  /** ジョーカー（card は null でよい） */
  joker?: boolean;
  can?: boolean;
  picked?: boolean;
  small?: boolean;
  onClick?: () => void;
  label?: string;
}) {
  const cls = "pcard" + (card || joker ? "" : " is-back") + (joker ? " is-joker" : "") + (can ? " can" : "") + (picked ? " is-picked" : "") + (small ? " is-small" : "");
  const suit = card ? SUITS[card.suit % SUITS.length] : null;
  const body = card && suit ? (
    <>
      <span className="pcard-rank">{card.rank}</span>
      <span className="pcard-mark">{suit.mark}</span>
    </>
  ) : joker ? (
    <>
      <svg viewBox="0 0 40 40" width="60%" aria-hidden>
        <path d="M6 30 L10 10 L17 22 L20 6 L23 22 L30 10 L34 30z" fill="#d0508e" stroke="#26324f" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="10" cy="9" r="3" fill="#ec9a22" />
        <circle cx="20" cy="5" r="3" fill="#3f7fc8" />
        <circle cx="30" cy="9" r="3" fill="#3a9a5c" />
      </svg>
      <span className="pcard-joker">
        ジョー
        <br />
        カー
      </span>
    </>
  ) : null;
  const style = suit ? ({ "--suit": suit.color } as React.CSSProperties) : undefined;
  const name = label ?? (joker ? "ジョーカー" : card && suit ? `${suit.name}の${card.rank}` : "裏向きのカード");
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

/**
 * カードの列（手札・場）。ids はカードの番号、cardOf で絵にする。
 * can(id) が true のカードは押せる（onPick）。picked は選んでいるカード。
 * カードの大きさ（small を渡さないとき）と重なり方は、これまでで一番多かった枚数で決める：
 * 出したり引いたりして枚数が変わっても、カードの大きさは変わらない
 */
export function CardRow({
  ids,
  cardOf,
  can,
  picked,
  onPick,
  small,
  hidden,
  isJoker,
  most: planned = 0,
  oneRow,
}: {
  ids: readonly number[];
  cardOf: (id: number) => PlayCard;
  can?: (id: number) => boolean;
  picked?: readonly number[];
  onPick?: (id: number) => void;
  small?: boolean;
  /** 裏向きで出す */
  hidden?: boolean;
  isJoker?: (id: number) => boolean;
  /** 手札が増えるゲーム用：はじめからこの枚数まで入る大きさにする（増えてもカードが小さくならないように） */
  most?: number;
  /** 横持ちのゲーム用：いつも1段に並べる（入りきらない分は重ねる。数字とマークは左に寄せて、重なっても見える） */
  oneRow?: boolean;
}) {
  const [most, setMost] = useState(Math.max(ids.length, planned));
  if (ids.length > most) setMost(ids.length);
  const many = Math.max(most, ids.length);
  // small を渡さないときは、画面の幅に合わせて大きく：6枚以上は2段に分けて、1段に並ぶ枚数で幅を決める
  // （大きくなりすぎないように上限あり）
  const tight = many > 16;
  const fluid = small === undefined && !tight;
  const perRow = many <= 5 ? 5 : Math.ceil(many / 2);
  // 17枚以上で small を渡さないとき：残りの高さを使う大きめのカードを、2段に重ねて並べる
  const stacked = small === undefined && tight && !oneRow;
  const cls = oneRow ? " is-row" : stacked ? " is-stacked" : (tight ? " is-tight" : "") + (fluid ? " is-fluid" : "");
  return (
    // 枚数が多いときは小さく、もっと多いときは少し重ねる（375px の幅に2〜3段で収まるように）
    <div
      className={"pcard-hand" + cls}
      style={oneRow || fluid || stacked ? ({ "--per-row": oneRow ? Math.max(many, 2) : perRow } as React.CSSProperties) : undefined}
    >
      {ids.map((id, i) => (
        <PlayingCard
          key={`${id}-${i}`}
          card={hidden || isJoker?.(id) ? null : cardOf(id)}
          joker={!hidden && isJoker?.(id)}
          small={small}
          can={can?.(id)}
          picked={picked?.includes(id)}
          onClick={onPick ? () => onPick(id) : undefined}
        />
      ))}
    </div>
  );
}

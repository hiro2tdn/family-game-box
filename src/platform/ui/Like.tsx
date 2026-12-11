/**
 * ゲームのいいね（ハート。ゲームごとに1つ、家族みんなで1つ）の絵。
 * ゲームの画面の名前の横のボタンと、ゲーム選択の一覧の表示で使う
 */

/** ハートの絵（filled で塗りつぶし＝いいね済み） */
export function HeartIcon({ filled, size = 18 }: { filled: boolean; size?: number }) {
  return (
    <svg className="heart-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path
        d="M12 20.5s-7.5-4.6-9.3-9.4C1.5 7.8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.5 3.3 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** いいねの印（ゲーム選択の一覧。表示だけ。いいねがなければ出さない） */
export function LikeMark({ liked }: { liked: boolean }) {
  if (!liked) return null;
  return (
    <span className="like-mark" role="img" aria-label="いいね" title="いいね">
      <HeartIcon filled size={14} />
    </span>
  );
}

/** いいねのボタン（もう一度押すと外す）。押せないときは disabled */
export function LikeButton({ liked, onToggle, disabled }: { liked: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      className={"like-btn" + (liked ? " is-on" : "")}
      aria-pressed={liked}
      aria-label="いいね"
      title="いいね"
      onClick={onToggle}
      disabled={disabled}
    >
      <HeartIcon filled={liked} size={22} />
    </button>
  );
}

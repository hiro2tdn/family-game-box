/**
 * ゲームの評価（高評価／低評価）の絵と数。結果の画面のボタンと、ゲーム選択の数で使う
 */
import type { GameStats } from "../../shared/stats";

/** 親指の絵（down で下向き＝低評価） */
export function ThumbIcon({ down = false, size = 18 }: { down?: boolean; size?: number }) {
  return (
    <svg className="thumb-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden style={down ? { transform: "scaleY(-1)" } : undefined}>
      <path
        d="M3 10.5h3.5v10H3z M8 20.5V10.2l4.2-6.4c.4-.6 1.2-.8 1.8-.4.6.4.9 1.1.7 1.8L13.6 9.5H19c1.2 0 2.1 1.1 1.9 2.3l-1.4 7c-.2 1-1 1.7-2 1.7z"
        fill="currentColor"
      />
    </svg>
  );
}

/** ゲームの評価の数（ゲーム選択。まだ誰も評価していなければ出さない） */
export function RatingCount({ stats }: { stats?: GameStats }) {
  if (!stats || stats.good + stats.bad === 0) return null;
  return (
    <small className="rating-count" aria-label={`高評価 ${stats.good}、低評価 ${stats.bad}`}>
      <span className="is-good">
        <ThumbIcon size={13} />
        {stats.good}
      </span>
      <span className="is-bad">
        <ThumbIcon down size={13} />
        {stats.bad}
      </span>
    </small>
  );
}

import type { AnyGameModule } from "../types";
import { LikeButton } from "./Like";

/**
 * 選んでいるゲームの名前と説明、タップで開く遊び方（ゲーム選択と、ゲーム中の「遊び方」で使う）。open なら遊び方を開いておく。
 * like を渡すと、名前の右にいいね（ハート）のボタンを出す
 */
export function GameGuide({
  game,
  note,
  open,
  like,
}: {
  game: AnyGameModule;
  note?: string;
  open?: boolean;
  like?: { liked: boolean; onToggle: () => void; disabled?: boolean };
}) {
  return (
    <div className="game-guide">
      <div className="game-guide-head">
        <p className="game-guide-name">
          {game.name}
          {note && <span className="game-guide-note">{note}</span>}
        </p>
        {like && <LikeButton {...like} />}
      </div>
      <p className="game-guide-desc">{game.description}</p>
      {game.howToPlay && (
        <details className="game-guide-rules" open={open}>
          <summary>遊び方</summary>
          <ul>
            {game.howToPlay.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

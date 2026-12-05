import type { AnyGameModule } from "../types";

/** えらんでいるゲームの名前と説明、タップで開く遊び方（ゲーム選択で使う） */
export function GameGuide({ game, note }: { game: AnyGameModule; note?: string }) {
  return (
    <div className="game-guide">
      <p className="game-guide-name">
        {game.name}
        {note && <span className="game-guide-note">{note}</span>}
      </p>
      <p className="game-guide-desc">{game.description}</p>
      {game.howToPlay && (
        <details className="game-guide-rules">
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

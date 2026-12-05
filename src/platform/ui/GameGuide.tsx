import type { AnyGameModule } from "../types";

/** ゲームの説明と、タップで開く遊び方（ゲーム選択で使う） */
export function GameGuide({ game }: { game: AnyGameModule }) {
  return (
    <div className="game-guide">
      <p className="game-guide-name">
        {game.name}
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

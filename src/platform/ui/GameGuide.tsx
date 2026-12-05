import type { AnyGameModule } from "../types";

/** ゲームの説明と、タップで開く遊び方（トップの「遊べるゲーム」と、ゲーム選択で使う） */
export function GameGuide({ game, as: Tag = "div" }: { game: AnyGameModule; as?: "div" | "li" }) {
  return (
    <Tag className="game-guide">
      <p className="game-guide-name">{game.name}</p>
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
    </Tag>
  );
}

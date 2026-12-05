import type { AnyGameModule } from "../types";

/** ゲームの説明と、タップで開く遊び方（トップの「遊べるゲーム」と、ゲーム選択で使う） */
export function GameGuide({ game, as: Tag = "div", plays }: { game: AnyGameModule; as?: "div" | "li"; /** 遊ばれた回数（あれば名前の横に出す） */ plays?: number }) {
  return (
    <Tag className="game-guide">
      <p className="game-guide-name">
        {game.name}
        {!!plays && <span className="game-guide-plays">{plays}回遊ばれた</span>}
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
    </Tag>
  );
}

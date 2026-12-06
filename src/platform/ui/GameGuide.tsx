import type { ReactNode } from "react";
import type { AnyGameModule } from "../types";

/** 選んでいるゲームの名前と説明、タップで開く遊び方（ゲーム選択と、ゲーム中の「遊び方」で使う）。open なら遊び方を開いておく。extra は名前の横に足すもの（評価の数など） */
export function GameGuide({ game, note, open, extra }: { game: AnyGameModule; note?: string; open?: boolean; extra?: ReactNode }) {
  return (
    <div className="game-guide">
      <p className="game-guide-name">
        {game.name}
        {note && <span className="game-guide-note">{note}</span>}
        {extra}
      </p>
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

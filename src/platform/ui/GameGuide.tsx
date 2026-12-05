import type { ReactNode } from "react";
import type { AnyGameModule } from "../types";

/**
 * ゲーム選択の下の欄：えらんでいるゲームの名前と説明、タップで開く遊び方、「始める」などのボタン（action）。
 * 画面の下にいつも出しておき、ゲームの一覧や設定はその上でスクロールする
 */
export function GameGuide({
  game,
  action,
  links,
  notice,
}: {
  game: AnyGameModule;
  /** 名前の横に置くもの（「始める」ボタン） */
  action?: ReactNode;
  /** 「遊び方」の横に置くもの（「設定を見る」など） */
  links?: ReactNode;
  /** 説明の下に出すお知らせ（始められないわけなど） */
  notice?: ReactNode;
}) {
  return (
    <div className="game-guide">
      <div className="game-guide-head">
        <p className="game-guide-name">{game.name}</p>
        {action}
      </div>
      <p className="game-guide-desc">{game.description}</p>
      {notice}
      {(game.howToPlay || links) && (
        <div className="game-guide-foot">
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
          {links}
        </div>
      )}
    </div>
  );
}

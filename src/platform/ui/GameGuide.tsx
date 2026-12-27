import type { AnyGameModule } from "../types";

/** 見出しをタップすると開く箇条書き */
function Fold({ title, lines, open }: { title: string; lines: string[]; open?: boolean }) {
  return (
    <details className="game-guide-rules" open={open}>
      <summary>{title}</summary>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}

/**
 * 選んでいるゲームの名前と説明、タップで開く遊び方・出てくるものの説明（ゲーム選択と、ゲーム中の「遊び方」で使う）。open なら遊び方を開いておく。
 */
export function GameGuide({
  game,
  note,
  open,
}: {
  game: AnyGameModule;
  note?: string;
  open?: boolean;
}) {
  return (
    <div className="game-guide">
      <p className="game-guide-name">
        {game.name}
        {note && <span className="game-guide-note">{note}</span>}
      </p>
      <p className="game-guide-desc">{game.description}</p>
      {game.howToPlay && <Fold title="遊び方" lines={game.howToPlay} open={open} />}
      {game.parts?.map((t) => <Fold key={t.title} title={t.title} lines={t.lines} />)}
    </div>
  );
}

import type { ReactNode } from "react";
import { PlayerChips, PlayerInfo, type PlayerPanelProps } from "./PlayerPanel";
import "./kit.css";

/**
 * 2〜4人のゲームの画面の枠：上（相手の側）にほかの人の札を横1列、真ん中にゲームの中身、下（自分の側）に自分の欄。
 * 中身は .kit-body（残りの高さに収まる。cq 単位で大きさを決められる）に入る。
 * 中身でよく使う見た目（マス目・ボタン・カード・パネル）は kit.css の共通のクラスで作れる
 */
export function GameFrame({
  className,
  children,
  hideChips,
  ...panel
}: PlayerPanelProps & {
  /** ゲームの名前のクラス（ゲームごとの style.css で使う） */
  className: string;
  children: ReactNode;
  /** ほかの人の札を出さない（任意。持ち駒の欄のように、相手の側に相手の情報を出すゲーム用） */
  hideChips?: boolean;
}) {
  return (
    <div className={`kit ${className}`}>
      {!hideChips && <PlayerChips {...panel} />}
      <div className="kit-body">{children}</div>
      <PlayerInfo {...panel} />
    </div>
  );
}

/**
 * 順番のゲームの盤で毎回書くことをまとめる：今の番（turn。終わっていたら -1）から、
 * 自分の番か（myTurn）と、GameFrame にそのまま渡せる props（frame）を作る。
 * 使い方：const { myTurn, frame } = turnFrame(props, turn); … <GameFrame className="x" {...frame} scores={…} hint="…">
 */
export function turnFrame(
  p: { myPlayer: number | null; disabled: boolean; playerLabels: string[]; onResign: (player: number) => void },
  turn: number,
) {
  const over = turn < 0;
  return {
    over,
    myTurn: !p.disabled && p.myPlayer !== null && turn === p.myPlayer,
    frame: {
      labels: p.playerLabels,
      myPlayer: p.myPlayer,
      turn,
      canResign: !p.disabled && !over,
      onResign: () => p.myPlayer !== null && p.onResign(p.myPlayer),
    },
  };
}

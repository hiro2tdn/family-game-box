import type { ReactNode } from "react";
import { MyBar, PlayerChips, type PlayerPanelProps } from "./PlayerPanel";
import "./kit.css";

/**
 * 2〜4人のゲームの画面の枠：上にほかの人の札、まん中にゲームの中身、下（自分の側）に自分の欄。
 * 中身は .kit-body（残りの高さに収まる。cq 単位で大きさを決められる）に入る。
 * 中身でよく使う見た目（マス目・ボタン・カード・パネル）は kit.css の共通のクラスで作れる
 */
export function GameFrame({
  className,
  children,
  ...panel
}: PlayerPanelProps & {
  /** ゲームの名前のクラス（ゲームごとの style.css で使う） */
  className: string;
  children: ReactNode;
}) {
  return (
    <div className={`kit ${className}`}>
      <PlayerChips {...panel} />
      <div className="kit-body">{children}</div>
      <MyBar {...panel} />
    </div>
  );
}

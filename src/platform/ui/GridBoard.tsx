import type { CSSProperties, ReactNode } from "react";
import "./kit.css";

export interface GridCell {
  /** マスの中に出すもの */
  content?: ReactNode;
  /** 足すクラス（is-seat・is-dark・is-last など。kit.css かゲームの style.css） */
  className?: string;
  /** 席の色をつける（seat-cN） */
  seat?: number;
  /** 押せる */
  can?: boolean;
  label?: string;
}

/**
 * マス目の盤（共通）。cols×rows のマスを、残りの幅と高さに収まる正方形でならべる。
 * cell(i) でマスごとの見た目、onCell(i) で押したとき。fit は盤に使える高さ（例："70cqh"）
 */
export function GridBoard({
  cols,
  rows,
  cell,
  onCell,
  fit,
  className,
}: {
  cols: number;
  rows: number;
  cell: (i: number) => GridCell;
  onCell?: (i: number) => void;
  fit?: string;
  className?: string;
}) {
  return (
    <div className={"kit-grid" + (className ? ` ${className}` : "")} style={{ "--cols": cols, "--rows": rows, ...(fit ? { "--fit": fit } : {}) } as CSSProperties}>
      {Array.from({ length: cols * rows }, (_, i) => {
        const c = cell(i);
        const cls = "kit-cell" + (c.seat !== undefined && c.seat >= 0 ? ` seat-c${c.seat}` : "") + (c.can ? " can" : "") + (c.className ? ` ${c.className}` : "");
        return (
          <button key={i} type="button" className={cls} disabled={!c.can} onClick={() => c.can && onCell?.(i)} aria-label={c.label}>
            {c.content}
          </button>
        );
      })}
    </div>
  );
}

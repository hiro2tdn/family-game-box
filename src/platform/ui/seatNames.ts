import { createContext, useContext } from "react";

/**
 * 席ごとの名前（入力した名前。CPU は「青（CPU）」など）。基盤（OnlinePlay）がゲームの画面のまわりで渡す。
 * ゲームの画面に渡す playerLabels と同じく、自分の席も名前で入っている
 */
export const SeatNamesContext = createContext<string[] | null>(null);

/** 席ごとの名前。基盤の外（テストなど）では labels をそのまま使う */
export function useSeatNames(labels: string[]): string[] {
  return useContext(SeatNamesContext) ?? labels;
}

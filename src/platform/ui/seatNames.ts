import { createContext, useContext } from "react";

/**
 * 席ごとの名前（入力した名前。CPU は「青（CPU）」など）。基盤（OnlinePlay）がゲームの画面のまわりで渡す。
 * ゲームの画面に渡す playerLabels は自分の席が「あなた」になっているので、
 * 遊ぶ人の欄（PlayerInfo など）で自分も含めて名前で出したいときはこちらを使う
 */
export const SeatNamesContext = createContext<string[] | null>(null);

/** 席ごとの名前。基盤の外（テストなど）では labels をそのまま使う */
export function useSeatNames(labels: string[]): string[] {
  return useContext(SeatNamesContext) ?? labels;
}

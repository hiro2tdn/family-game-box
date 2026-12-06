import { createContext, useContext, useEffect, type ReactNode } from "react";

/**
 * 結果の欄：ゲームが終わると、基盤（OnlinePlay）が結果（勝ち負け・もう一度・スタンプ）をここに入れる。
 * 遊ぶ人の欄（PlayerInfo）は、結果があれば番の案内の欄の代わりに結果を出す（みんなの札は最後の点数のまま残る）
 * （盤は上に見えたままなので、「画面を見る」のような切り替えはいらない）。
 * register：結果を出す枠がこの画面にあることを基盤に知らせる（ない画面では、基盤が盤の下に自分で出す）
 */
export interface ResultSlot {
  node: ReactNode | null;
  register: () => () => void;
}

export const ResultSlotContext = createContext<ResultSlot | null>(null);

/** 結果（なければ null）。呼んだ部品が結果を出す枠になる */
export function useResultSlot(): ReactNode | null {
  const slot = useContext(ResultSlotContext);
  const register = slot?.register;
  useEffect(() => register?.(), [register]);
  return slot?.node ?? null;
}

/** 結果が出ているか（結果を出す枠にはならない。終わったら「今の番」を消すときなどに使う） */
export function useHasResult(): boolean {
  return useContext(ResultSlotContext)?.node != null;
}

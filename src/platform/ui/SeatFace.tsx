import { createContext, useContext } from "react";
import type { Look } from "../../shared/avatar";
import { Avatar, CpuAvatar } from "./Avatar";

/** 席ごとの見た目（looks[席]。CPU の席は "cpu"、まだ届いていない人は null）。基盤（MatchScreen）がゲームの画面のまわりで渡す */
export type SeatLook = Look | "cpu" | null;
export const SeatLooksContext = createContext<readonly SeatLook[]>([]);

/**
 * 席の人の顔（背景は席の色）。見た目がない間は、席の色の丸（.seat-dot）だけ。
 * 顔があるときも丸は隠して置いておき、席の色と駒の色が違うゲーム（リバーシなど）が、顔の隅に駒の色として出せるようにする
 */
export function SeatFace({ seat }: { seat: number }) {
  const look = useContext(SeatLooksContext)[seat] ?? null;
  return (
    <span className={"seat-face" + (look ? " has-look" : "")} aria-hidden>
      {look === "cpu" ? <CpuAvatar color="var(--seat)" /> : look && <Avatar look={look} color="var(--seat)" />}
      <span className="seat-dot" />
    </span>
  );
}

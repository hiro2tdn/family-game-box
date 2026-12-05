/**
 * 自分の名前（トップで入れる）。ブラウザに保存し、部屋に入るときに使う（部屋を出ても残す）。
 * 部屋の中では変えない。
 */
import { cleanName } from "../shared/room-protocol";

const NAME_KEY = "kazoku-game-box:name";

export function loadName(): string {
  try {
    return cleanName(localStorage.getItem(NAME_KEY));
  } catch {
    return "";
  }
}

export function storeName(name: string) {
  try {
    const clean = cleanName(name);
    if (clean) localStorage.setItem(NAME_KEY, clean);
    else localStorage.removeItem(NAME_KEY);
  } catch {
    /* 保存できなくても遊べるので無視 */
  }
}

/**
 * 自分の名前と色（部屋に入ってから、ゲーム選択で入れる・えらぶ）。ブラウザに保存し、次に部屋に入ったときも使う（部屋を出ても残す）。
 * ゲーム選択の間は変えられる。ゲーム中は変えない（始めたときの名前と色をゲームに記録する）。
 */
import { cleanName } from "../shared/room-protocol";

const NAME_KEY = "kazoku-game-box:name";
const COLOR_KEY = "kazoku-game-box:color";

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

/** 前にえらんだ色の番号（なければ -1） */
export function loadColor(): number {
  try {
    const n = Number(localStorage.getItem(COLOR_KEY) ?? "-1");
    return Number.isInteger(n) ? n : -1;
  } catch {
    return -1;
  }
}

export function storeColor(color: number) {
  try {
    localStorage.setItem(COLOR_KEY, String(color));
  } catch {
    /* 保存できなくても遊べるので無視 */
  }
}

/**
 * 自分の名前と見た目（トップか、部屋に入ってからゲーム選択で入れる・作る）。ブラウザに保存し、次に部屋に入ったときも使う（部屋を出ても残す）。
 * ゲーム選択の間は変えられる。ゲーム中は変えない（始めたときの名前をゲームに記録する）。
 */
import { cleanLook, randomLook, type Look } from "../shared/avatar";
import { cleanName } from "../shared/room-protocol";

const NAME_KEY = "kazoku-game-box:name";
const LOOK_KEY = "kazoku-game-box:look";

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

/** 自分の見た目。まだ作っていなければ、おまかせで作って残す（はじめから、人ごとに違う顔になる） */
export function loadLook(): Look {
  try {
    const saved = cleanLook(JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null"));
    if (saved) return saved;
  } catch {
    /* 読めなければ、作り直す */
  }
  const look = randomLook();
  storeLook(look);
  return look;
}

export function storeLook(look: Look) {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    /* 保存できなくても遊べるので無視 */
  }
}

/** 作った村を、このスマホの中だけに覚えておく（「保存した村」。村は相手に見せないので、サーバーには残さない） */
import { villageError, type Village } from "./village";

const KEY = "kazoku-game-box:village";
/** 気に入った村を残しておける数 */
export const SLOTS = 5;

export interface SavedVillages {
  /** 前回の村（「完成」を押すたびに自動で残る） */
  last: Village | null;
  slots: (Village | null)[];
}

/** こわれたデータや、今の決まりでは置けない村は、なかったことにする。施設の数が増えて足りない村はそのまま（選んだあと、足りない分を自分で置く） */
const clean = (v: unknown): Village | null => (villageError(v) === null ? (v as Village) : null);

export function loadVillages(): SavedVillages {
  let raw: { last?: unknown; slots?: unknown } | null = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    // 読めなければ、空から
  }
  const slots = Array.isArray(raw?.slots) ? raw.slots : [];
  return { last: clean(raw?.last), slots: Array.from({ length: SLOTS }, (_, i) => clean(slots[i])) };
}

/** 覚える。覚えられない設定のスマホでは false */
export function saveVillages(all: SavedVillages): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

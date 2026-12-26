/**
 * 見た目（部屋の中で自分を表す顔の絵）。選んだパーツの番号の並びだけを送り合い、絵は src/platform/ui/Avatar.tsx が描く。
 * 背景の色は持たない（その人の色・席の色を使う）。
 * 並びの順とパーツの番号は、スマホに保存した見た目と同じ意味を保つため、変えずに後ろに足す
 */
export const LOOK_PARTS = [
  { key: "skin", label: "肌の色", group: "face", count: 5 },
  { key: "hair", label: "髪型", group: "hair", count: 12 },
  { key: "hairColor", label: "髪の色", group: "hair", count: 8 },
  { key: "eyes", label: "目", group: "face", count: 8 },
  { key: "mouth", label: "口", group: "face", count: 8 },
  { key: "deco", label: "顔の飾り", group: "face", count: 6 },
  { key: "glasses", label: "メガネ", group: "wear", count: 4 },
  { key: "hat", label: "帽子", group: "wear", count: 8 },
  { key: "hatColor", label: "帽子の色", group: "wear", count: 8 },
  { key: "clothes", label: "服", group: "clothes", count: 6 },
  { key: "clothesColor", label: "服の色", group: "clothes", count: 8 },
  { key: "pattern", label: "背景の柄", group: "back", count: 6 },
] as const;

export type LookKey = (typeof LOOK_PARTS)[number]["key"];

/** 見た目：LOOK_PARTS の順の、選んだ番号 */
export type Look = number[];

export const lookIndex = (key: LookKey): number => LOOK_PARTS.findIndex((p) => p.key === key);

/** 受け取った（保存してあった）見た目を確かめる。形が違えば null。前の版より増えたパーツは 0、おかしな番号も 0 */
export function cleanLook(v: unknown): Look | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  return LOOK_PARTS.map((p, i) => {
    const n: unknown = v[i];
    return typeof n === "number" && Number.isInteger(n) && n >= 0 && n < p.count ? n : 0;
  });
}

/** 受け取った、部屋の人の見た目の一覧（looks[人の番号]）を確かめる */
export const cleanLooks = (v: unknown): (Look | null)[] => (Array.isArray(v) ? v.map(cleanLook) : []);

/** おまかせ：メガネ・帽子・顔の飾りは、半分くらいはなしにする */
export function randomLook(random: () => number = Math.random): Look {
  const optional: LookKey[] = ["deco", "glasses", "hat"];
  return LOOK_PARTS.map((p) => (optional.includes(p.key) && random() < 0.5 ? 0 : Math.min(p.count - 1, Math.floor(random() * p.count))));
}

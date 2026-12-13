/**
 * ジュースつぎのコップの形（絵だけ。どの形も、ふちまでがちょうど 200 mL）。
 * 形は「高さ（0 底〜1 ふち）ごとの幅」で決める。丸いコップなので、ある高さまでの量は 幅² を足したものに比べる。
 * 入った量（ふちまでを 100）から水面の高さを出すのに使う
 */
export interface CupShape {
  name: string;
  /** 中身の高さ・ふちの幅（絵の px） */
  height: number;
  width: number;
  /** 下の足の高さ（足つきのグラス） */
  stem: number;
  /** 取っ手 */
  handle: boolean;
  /** 高さ h（0〜1）での幅（ふちの幅を 1 として） */
  prof: (h: number) => number;
}

export const SHAPES: CupShape[] = [
  { name: "コップ", height: 92, width: 52, stem: 0, handle: false, prof: () => 1 },
  { name: "広がるグラス", height: 96, width: 62, stem: 0, handle: false, prof: (h) => 0.6 + 0.4 * h },
  { name: "マグカップ", height: 74, width: 50, stem: 0, handle: true, prof: () => 1 },
  { name: "丸いグラス", height: 62, width: 56, stem: 34, handle: false, prof: (h) => Math.max(0.18, Math.sqrt(1 - (1 - h) ** 2)) },
  { name: "すぼまったグラス", height: 94, width: 42, stem: 0, handle: false, prof: (h) => 1.45 - 0.45 * h },
];

const STEPS = 60;
/** 高さ k/STEPS までの量（ふちまでを 1） */
const tables = SHAPES.map((sh) => {
  const acc = [0];
  for (let k = 1; k <= STEPS; k++) {
    const h = (k - 0.5) / STEPS;
    acc.push(acc[k - 1] + sh.prof(h) ** 2);
  }
  return acc.map((v) => v / acc[STEPS]);
});

/** 入った量（ふちまでを 100）から、水面の高さ（0〜1）。100 をこえたら 1 */
export function heightOf(shape: number, level: number): number {
  const t = tables[shape];
  const v = Math.max(0, Math.min(1, level / 100));
  let k = 1;
  while (k < STEPS && t[k] < v) k++;
  const f = (v - t[k - 1]) / Math.max(1e-9, t[k] - t[k - 1]);
  return Math.min(1, (k - 1 + Math.max(0, Math.min(1, f))) / STEPS);
}

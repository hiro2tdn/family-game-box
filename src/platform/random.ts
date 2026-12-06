/** シードから決まる乱数（0 以上 1 未満を返す関数）。同じシードなら同じ並びになる */
export function seededRandom(seed: number): () => number {
  let a = seed | 0;
  return () => {
    let t = (a = (a + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 2つの数を混ぜて1つのシードにする（ゲームのシードと手数から、CPU の手ごとのシードを作る） */
export function mixSeed(a: number, b: number): number {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (b | 0) ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) | 0;
}

/** シードから決まる順番に並べかえた新しい配列（元の配列は変えない） */
export function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * サイコロの目（1〜6）。ゲームのシードと「何回目に振ったか」から決まるので、どの端末でも同じ目になる。
 * サイコロを使うゲームは、状態に振った回数を持っておき、振るたびに1つ増やす
 */
export function dieRoll(seed: number, count: number): number {
  return 1 + Math.floor(seededRandom(mixSeed(seed, count))() * 6);
}

/** サイコロを n こふった目（seed で決まる） */
export function diceRoll(seed: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => dieRoll(seed, i));
}

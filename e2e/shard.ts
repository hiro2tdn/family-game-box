/**
 * CI で画面の確認をいくつかのジョブに分けて同時に動かすための分け方（環境変数 E2E_SHARD="何番目/いくつ"）。
 * Playwright の --shard はテストの数で前から順に切るだけで、時間のかかる「部品の大きさ」の確認が偏るので、自分で分ける：
 * - 最後のジョブ：sizes.spec.ts 以外の全部（軽い確認）
 * - それ以外のジョブ：sizes.spec.ts のテストを順番に1つずつ配る
 * E2E_SHARD がない（手元で動かす）ときは全部を動かす
 */
const match = /^(\d+)\/(\d+)$/.exec(process.env.E2E_SHARD ?? "");

export const shard = match ? { current: Number(match[1]), total: Number(match[2]) } : null;

if (shard && (shard.total < 2 || shard.current < 1 || shard.current > shard.total)) {
  throw new Error(`E2E_SHARD は "1/3" のように、2つ以上に分けて書く（今は ${process.env.E2E_SHARD}）`);
}

/** sizes.spec.ts の index 番目のテストを、このジョブで動かすか */
export function runsSizesTest(index: number): boolean {
  if (!shard) return true;
  return index % (shard.total - 1) === shard.current - 1;
}

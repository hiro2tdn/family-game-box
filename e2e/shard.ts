/**
 * CI で画面の確認をいくつかのジョブに分けて同時に動かすための分け方（環境変数 E2E_SHARD="何番目/いくつ"）。
 * Playwright の --shard はテストの数で前から順に切るだけで、時間のかかる「部品の大きさ」の確認が偏るので、自分で分ける：
 * - 最後の LIGHT_JOBS 個のジョブ：sizes.spec.ts 以外の全部（軽い確認）を、Playwright の shard で同じ数ずつ分ける
 * - それ以外のジョブ：sizes.spec.ts のテストを順番に1つずつ配る
 * E2E_SHARD がない（手元で動かす）ときは全部を動かす
 */
const match = /^(\d+)\/(\d+)$/.exec(process.env.E2E_SHARD ?? "");

/** 軽い確認（sizes.spec.ts 以外）を受け持つジョブの数 */
const LIGHT_JOBS = 2;

export const shard = match ? { current: Number(match[1]), total: Number(match[2]) } : null;

if (shard && (shard.total <= LIGHT_JOBS || shard.current < 1 || shard.current > shard.total)) {
  throw new Error(`E2E_SHARD は "1/5" のように、${LIGHT_JOBS + 1}つ以上に分けて書く（今は ${process.env.E2E_SHARD}）`);
}

/** sizes.spec.ts を受け持つジョブの数 */
const sizesJobs = shard ? shard.total - LIGHT_JOBS : 0;

/** このジョブが軽い確認を受け持つなら、その何番目か（Playwright の shard の設定）。sizes.spec.ts のジョブなら null */
export const lightShard = shard && shard.current > sizesJobs ? { current: shard.current - sizesJobs, total: LIGHT_JOBS } : null;

/** sizes.spec.ts の index 番目のテストを、このジョブで動かすか */
export function runsSizesTest(index: number): boolean {
  if (!shard) return true;
  return index % sizesJobs === shard.current - 1;
}

/**
 * 時間をはかる操作（早押しなど。スマホが「出てから押すまで」の ms をはかって送る）の共通の決まり。docs/spec/online.md 2.2
 * React を使わないので、ルール（rules.ts）からも画面からも読める
 */

/** 3・2・1 の数え始める数 */
export const COUNT_FROM = 3;
/** 3・2・1 の1つ数える時間 */
export const COUNT_STEP_MS = 800;
/** 3・2・1 が終わるまで（この時間のあとに、最初のできごとが出る） */
export const COUNTDOWN_MS = COUNT_FROM * COUNT_STEP_MS;

/**
 * 部屋のサーバーは、できごとを送った時刻と操作が届いた時刻から「少なくともこれだけはかかった」時間を出す（通信の往復と画面の遅れの分だけ長めに出る）。
 * 送られた ms がそれより TIME_SLACK_MS 以上短ければ、その時間に直す。ふつうの通信（往復 0.3 秒くらいまで）なら、正しく送った ms は変わらない
 */
export const TIME_SLACK_MS = 400;
/** 人が押せる一番短い時間。これより短い ms は、この時間に直す */
export const MIN_TAP_MS = 100;

/** 円周率の小数点以下の数字（「3.」のあと）を、計算で作る（マチンの公式。打ちまちがいが起きないように、書き写さない） */
function piDecimals(count: number): string {
  // 終わりの方の桁は切り捨てでずれるので、10桁よぶんに計算して捨てる
  const one = 10n ** BigInt(count + 10);
  /** arctan(1/x) */
  const arctan = (x: bigint): bigint => {
    let term = one / x;
    let sum = term;
    for (let n = 3n, sign = -1n; term > 0n; n += 2n, sign = -sign) {
      term /= x * x;
      sum += (sign * term) / n;
    }
    return sum;
  };
  const pi = 4n * (4n * arctan(5n) - arctan(239n));
  return pi.toString().slice(1, count + 1);
}

/** 一度に選ぶ桁の数 */
export const BLOCK = 5;
/** 問題の数（ここまで全部当てたら終わり） */
export const STEPS = 200;
export const DIGITS = BLOCK * STEPS;

/** 小数点以下の数字の全部（円周率となえでも使う） */
export const DECIMALS = piDecimals(DIGITS);

/** step 番目（0 から）の5桁 */
export const blockOf = (step: number): string => DECIMALS.slice(step * BLOCK, (step + 1) * BLOCK);

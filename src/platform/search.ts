/**
 * CPU のための先読み（ゲームに依らない部品）。
 * αβ法を1手ずつ深くしながら（反復深化）くり返し、読んだ局面の数が上限に達したら、
 * 最後まで読み切れた深さの結果を使う。上限は局面の数で決めるので、同じ局面なら毎回同じ結果になる
 * （端末の速さで手が変わらない）。
 *
 * ゲームが用意すれば使う工夫（どちらも任意）：
 * - hash：一度読んだ局面の結果を覚えておき、同じ局面をくり返し読まない（置換表）
 * - captures：読みの終わりで駒の取り合いの途中なら、取り合いが落ち着くまで読み足す（静止探索）
 */

/** 勝ち・負けの点。早く勝つ・遅く負けるほど良くなるように、手数を引く */
export const WIN_SCORE = 1_000_000;
const MATE_ZONE = WIN_SCORE - 10_000;

export interface SearchGame<S, M> {
  /** 指せる手（よさそうな順に並べると速く読める） */
  moves(s: S): M[];
  /** 手を指したあとの局面 */
  play(s: S, m: M): S;
  /** 次に指す席 */
  turn(s: S): number;
  /** 終わった局面なら、me から見た点（勝ちは WIN_SCORE 以上、負けは -WIN_SCORE 以下、引き分けは 0 前後）。終わっていなければ null */
  terminal(s: S, me: number): number | null;
  /** 終わっていない局面の、me から見た点 */
  evaluate(s: S, me: number): number;
  /** 手が同じかどうか（前に一番よかった手を先に読むため） */
  same(a: M, b: M): boolean;
  /** 局面を表す文字列（任意。あれば置換表を使う） */
  hash?(s: S): string;
  /** 駒を取る手など、局面が大きく動く手（任意。あれば静止探索をする） */
  captures?(s: S): M[];
}

export interface SearchLimits {
  /** 読む局面の数の上限 */
  maxNodes: number;
  /** 読む深さの上限 */
  maxDepth: number;
}

class OutOfBudget extends Error {}

const EXACT = 0;
const LOWER = 1;
const UPPER = 2;
interface Entry<M> {
  depth: number;
  score: number;
  flag: number;
  best: M | undefined;
}

/** 勝ち負けの点は「そこから何手で決まるか」に直して覚える（読む場所が変わっても使えるように） */
const toStored = (v: number, ply: number) => (v > MATE_ZONE ? v + ply : v < -MATE_ZONE ? v - ply : v);
const fromStored = (v: number, ply: number) => (v > MATE_ZONE ? v - ply : v < -MATE_ZONE ? v + ply : v);

/** 静止探索で読み足す深さの上限 */
const QUIESCENCE_DEPTH = 6;

/**
 * root で me が指す手のうち、いちばんよい手の一覧（同じ点の手が複数あれば全部）。
 * 指せる手がなければ空。
 */
export function bestMoves<S, M>(game: SearchGame<S, M>, root: S, me: number, limits: SearchLimits): M[] {
  let rootMoves = game.moves(root);
  if (rootMoves.length <= 1) return rootMoves;
  let nodes = 0;
  const table = new Map<string, Entry<M>>();
  const count = () => {
    if (++nodes > limits.maxNodes) throw new OutOfBudget();
  };

  const quiesce = (s: S, ply: number, q: number, alpha: number, beta: number): number => {
    count();
    const t = game.terminal(s, me);
    if (t !== null) return t > 0 ? t - ply : t < 0 ? t + ply : t;
    const stand = game.evaluate(s, me);
    if (q === 0 || !game.captures) return stand;
    const maximize = game.turn(s) === me;
    // 取らないで止めることもできる（その点を下限・上限にする）
    let best = stand;
    if (maximize ? best >= beta : best <= alpha) return best;
    if (maximize) alpha = Math.max(alpha, best);
    else beta = Math.min(beta, best);
    for (const m of game.captures(s)) {
      const v = quiesce(game.play(s, m), ply + 1, q - 1, alpha, beta);
      if (maximize) {
        if (v > best) best = v;
        if (v > alpha) alpha = v;
      } else {
        if (v < best) best = v;
        if (v < beta) beta = v;
      }
      if (alpha >= beta) break;
    }
    return best;
  };

  const search = (s: S, depth: number, ply: number, alpha: number, beta: number): number => {
    const t = game.terminal(s, me);
    if (t !== null) {
      count();
      return t > 0 ? t - ply : t < 0 ? t + ply : t;
    }
    if (depth === 0) return quiesce(s, ply, QUIESCENCE_DEPTH, alpha, beta);
    count();
    const key = game.hash?.(s);
    const hit = key !== undefined ? table.get(key) : undefined;
    if (hit && hit.depth >= depth) {
      const v = fromStored(hit.score, ply);
      if (hit.flag === EXACT) return v;
      if (hit.flag === LOWER && v >= beta) return v;
      if (hit.flag === UPPER && v <= alpha) return v;
    }
    const alpha0 = alpha;
    const beta0 = beta;
    const maximize = game.turn(s) === me;
    let best = maximize ? -Infinity : Infinity;
    let bestMove: M | undefined;
    let moves = game.moves(s);
    // 前に読んだときに一番よかった手を先に読む
    const prior = hit?.best;
    if (prior !== undefined) moves = [prior, ...moves.filter((m) => !game.same(m, prior))];
    for (const m of moves) {
      const v = search(game.play(s, m), depth - 1, ply + 1, alpha, beta);
      if (maximize ? v > best : v < best) {
        best = v;
        bestMove = m;
      }
      if (maximize) {
        if (v > alpha) alpha = v;
      } else if (v < beta) beta = v;
      if (alpha >= beta) break;
    }
    if (key !== undefined) {
      const flag = best <= alpha0 ? UPPER : best >= beta0 ? LOWER : EXACT;
      table.set(key, { depth, score: toStored(best, ply), flag, best: bestMove });
    }
    return best;
  };

  let result: M[] = [rootMoves[0]];
  for (let depth = 1; depth <= limits.maxDepth; depth++) {
    try {
      let bestScore = -Infinity;
      let bests: M[] = [];
      for (const m of rootMoves) {
        // 同じ点の手も見分けられるように、いまの最高点より 1 低いところを下限にして読む
        const v = search(game.play(root, m), depth - 1, 1, bestScore - 1, Infinity);
        if (v > bestScore) {
          bestScore = v;
          bests = [m];
        } else if (v === bestScore) bests.push(m);
      }
      result = bests;
      // 勝ちか負けが読み切れたら、それ以上深く読まない
      if (Math.abs(bestScore) > MATE_ZONE) break;
      // 次の深さでは、いちばんよかった手から読む
      rootMoves = [...bests, ...rootMoves.filter((m) => !bests.some((b) => game.same(b, m)))];
    } catch (e) {
      if (e instanceof OutOfBudget) break;
      throw e;
    }
  }
  return result;
}

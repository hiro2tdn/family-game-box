import { seededRandom } from "../../platform/random";
import { COLS, dropRow, firstOk, lineThrough, openCols, type ConnectAction, type ConnectState } from "./engine";

/** その席が col に落としたら勝つか */
function winsAt(cells: number[][], col: number, p: number): boolean {
  const r = dropRow(cells, col);
  if (r < 0) return false;
  cells[r][col] = p;
  const ok = lineThrough(cells, r, col) !== null;
  cells[r][col] = -1;
  return ok;
}

/** (r, c) に p を置いたときの、周りの並び具合の点（自分のコマが続くほど高い） */
function shapeScore(cells: number[][], r: number, c: number, p: number): number {
  let score = 0;
  for (const [dr, dc] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]) {
    let run = 1;
    let open = 0;
    for (const s of [1, -1]) {
      let y = r + dr * s;
      let x = c + dc * s;
      while (y >= 0 && y < cells.length && x >= 0 && x < COLS && cells[y][x] === p) {
        run++;
        y += dr * s;
        x += dc * s;
      }
      if (y >= 0 && y < cells.length && x >= 0 && x < COLS && cells[y][x] < 0) open++;
    }
    if (open > 0) score += run * run * open;
  }
  return score;
}

/**
 * CPU の手（決定的）。
 * 1. 自分が勝てる列があれば落とす
 * 2. ほかの人が次に勝てる列があれば、ふさぐ（次の番の人を先に）
 * 3. 落とすと、その上にほかの人が置いて勝ててしまう列はさける
 * 4. あとは、真ん中寄りで、自分の並びがのびる列（同じくらいならシードで選ぶ）
 */
export function cpuAction(state: ConnectState, player: number, seed: number): ConnectAction {
  const rand = seededRandom(seed);
  const cells = state.cells.map((row) => [...row]);
  const cols = openCols(cells).filter((c) => firstOk(state, c));
  const others = Array.from({ length: state.players - 1 }, (_, i) => (player + 1 + i) % state.players);

  const win = cols.find((c) => winsAt(cells, c, player));
  if (win !== undefined) return { type: "drop", col: win };
  for (const o of others) {
    const block = cols.find((c) => winsAt(cells, c, o));
    if (block !== undefined) return { type: "drop", col: block };
  }

  let best: number[] = [];
  let bestScore = -Infinity;
  for (const c of cols) {
    const r = dropRow(cells, c);
    cells[r][c] = player;
    // 上に置かれて、ほかの人が勝つ
    const danger = r > 0 && others.some((o) => winsAt(cells, c, o));
    cells[r][c] = -1;
    const score =
      (danger ? -1000 : 0) +
      shapeScore(cells, r, c, player) * 2 +
      Math.max(...others.map((o) => shapeScore(cells, r, c, o))) +
      (3 - Math.abs(c - 3)) * 2 +
      rand() * 3;
    if (score > bestScore) {
      bestScore = score;
      best = [c];
    } else if (score === bestScore) best.push(c);
  }
  return { type: "drop", col: best[Math.floor(rand() * best.length)] };
}

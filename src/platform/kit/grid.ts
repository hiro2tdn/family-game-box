/** マス目の盤の共通の道具。マスは 行*cols+列 の番号で持つ */
export interface GridSize {
  cols: number;
  rows: number;
}
export const rcOf = (g: GridSize, i: number) => ({ r: Math.floor(i / g.cols), c: i % g.cols });
export const idxOf = (g: GridSize, r: number, c: number) => r * g.cols + c;
export const inGrid = (g: GridSize, r: number, c: number) => r >= 0 && r < g.rows && c >= 0 && c < g.cols;

export const DIRS4: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];
export const DIRS8: [number, number][] = [...DIRS4, [-1, -1], [-1, 1], [1, -1], [1, 1]];

/** となりのマス（4方向か8方向） */
export function neighborsOf(g: GridSize, i: number, dirs = DIRS4): number[] {
  const { r, c } = rcOf(g, i);
  return dirs.filter(([dr, dc]) => inGrid(g, r + dr, c + dc)).map(([dr, dc]) => idxOf(g, r + dr, c + dc));
}

/** start からつながっている（ok が true の）マス */
export function floodFrom(g: GridSize, start: number, ok: (i: number) => boolean, dirs = DIRS4): number[] {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const i = stack.pop()!;
    for (const j of neighborsOf(g, i, dirs)) {
      if (!seen.has(j) && ok(j)) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return [...seen];
}

/** 席ごとのスタートのすみ（左下・右上・左上・右下） */
export const cornerOf = (g: GridSize, seat: number): number =>
  [idxOf(g, g.rows - 1, 0), idxOf(g, 0, g.cols - 1), 0, idxOf(g, g.rows - 1, g.cols - 1)][seat % 4];

import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { canSwap, distance, N, type HexAction, type HexState } from "./rules";
import "./style.css";

/** 六角形の中心（ひし形を、縦に長くなるように回してならべる） */
const R = 10;
const W = Math.sqrt(3) * R;
const center = (i: number) => {
  const r = Math.floor(i / N);
  const c = i % N;
  return { x: (c - r) * (W / 2), y: (c + r) * (R * 1.5) };
};
const HEX = Array.from({ length: 6 }, (_, k) => {
  const a = (Math.PI / 3) * k + Math.PI / 6;
  return `${(Math.cos(a) * R * 0.97).toFixed(2)},${(Math.sin(a) * R * 0.97).toFixed(2)}`;
}).join(" ");

export function Board(props: BoardProps<HexState, HexAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const path = new Set(s.path);
  const pts = Array.from({ length: N * N }, (_, i) => center(i));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const pad = R * 1.6;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const w = Math.max(...xs) - minX + pad;
  const h = Math.max(...ys) - minY + pad;
  // 辺の線（外側に少しずらす）：席0 は右上と左下の辺、席1 は左上と右下の辺
  const edge = (cells: number[], seat: number, dx: number, dy: number) => (
    <polyline
      points={cells.map((i) => `${center(i).x + dx * W * 0.55},${center(i).y + dy * R * 0.95}`).join(" ")}
      className={`hx-edge seat-c${seat}`}
    />
  );
  const row = (r: number) => Array.from({ length: N }, (_, c) => r * N + c);
  const col = (c: number) => Array.from({ length: N }, (_, r) => r * N + c);
  return (
    <GameFrame
      className="hex"
      {...frame}
      scores={[0, 1].map((p) => {
        const d = distance(s.board, p);
        return d === Infinity ? "×" : `あと${d}`;
      })}
      hint={myTurn && canSwap(s) ? "置くか「入れかえる」" : "空いているマスをタップ"}
    >
      <p className="kit-sub hx-goal">
        {me === 0 ? "右上と左下" : "左上と右下"}の
        <br />
        {props.playerLabels[me]}の色の辺を
        <br />
        つなごう
      </p>
      <svg className="hx-board" viewBox={`${minX} ${minY} ${w} ${h}`} role="img" aria-label="盤">
        {edge(row(0), 0, 1, -1)}
        {edge(row(N - 1), 0, -1, 1)}
        {edge(col(0), 1, -1, -1)}
        {edge(col(N - 1), 1, 1, 1)}
        {s.board.map((p, i) => {
          const { x, y } = pts[i];
          const can = myTurn && p < 0;
          return (
            <g key={i} transform={`translate(${x} ${y})`} onClick={() => can && props.onAction({ type: "put", at: i })} className={can ? "hx-can" : ""}>
              <polygon points={HEX} className={"hx-cell" + (s.last === i ? " is-last" : "") + (path.has(i) ? " is-path" : "")} />
              {p >= 0 && <circle r={R * 0.62} className={`hx-stone seat-c${p}`} />}
            </g>
          );
        })}
      </svg>
      <div className="kit-row hx-swap" style={{ visibility: myTurn && canSwap(s) ? "visible" : "hidden" }}>
        <button type="button" className="kit-btn" onClick={() => props.onAction({ type: "swap" })}>
          入れかえる
        </button>
      </div>
    </GameFrame>
  );
}

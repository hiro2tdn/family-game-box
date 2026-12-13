import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { cornerOf, GOAL, movesOf, PIECES, SAFE, type LudoAction, type LudoState } from "./rules";
import "./style.css";

type RC = [number, number];
/** 盤の1周（角0 のスタートから。15×15 のマス目の [行, 列]） */
const PATH: RC[] = [];
const run = (r: number, c: number, dr: number, dc: number, n: number) => {
  for (let k = 0; k < n; k++) PATH.push([r + dr * k, c + dc * k]);
};
run(6, 1, 0, 1, 5);
run(5, 6, -1, 0, 6);
PATH.push([0, 7], [0, 8]);
run(1, 8, 1, 0, 5);
run(6, 9, 0, 1, 6);
PATH.push([7, 14], [8, 14]);
run(8, 13, 0, -1, 5);
run(9, 8, 1, 0, 6);
PATH.push([14, 7], [14, 6]);
run(13, 6, -1, 0, 5);
run(8, 5, 0, -1, 6);
PATH.push([7, 0], [6, 0]);
/** 時計回りに90度×k 回す */
const rot = ([r, c]: RC, k: number): RC => (k === 0 ? [r, c] : rot([c, 14 - r], k - 1));
/** 角0 のゴールの列と、ふり出しの場所 */
const HOME: RC[] = [1, 2, 3, 4, 5].map((c) => [7, c]);
const BASE: RC[] = [[2, 2], [3, 3], [2, 3], [3, 2]];
const GOAL_SPOT: RC = [7, 6.3];

/** 駒の進んだ数 → 盤の上の位置 */
function spotOf(corner: number, pos: number, piece: number): RC {
  if (pos < 0) return rot(BASE[piece], corner);
  if (pos <= 50) return PATH[(corner * 13 + pos) % 52];
  if (pos < GOAL) return rot(HOME[pos - 51], corner);
  return rot(GOAL_SPOT, corner);
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<LudoState, LudoAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, s.over ? -1 : s.turn);
  const movable = new Set(myTurn && s.die !== null ? movesOf(s, s.turn, s.die) : []);
  const seatOfCorner = (k: number) => Array.from({ length: s.players }, (_, p) => p).find((p) => cornerOf(s.players, p) === k) ?? -1;
  const last = s.last;
  const message = !last
    ? "6が出たら駒を出せます"
    : `${playerLabels[last.seat]}は ${last.die}` +
      (last.piece === null ? "。動かせる駒がありません" : last.captured.length ? `。${last.captured.map((p) => playerLabels[p]).join("・")}の駒をふり出しに戻した！` : "") +
      (last.again ? "。6なのでもう1回" : "");
  // 同じマスにいる駒は少しずらす
  const seen = new Map<string, number>();
  const tokens = s.pieces.flatMap((ps, seat) =>
    ps.map((pos, k) => {
      const [r, c] = spotOf(cornerOf(s.players, seat), pos, k);
      const key = `${r},${c}`;
      const n = seen.get(key) ?? 0;
      seen.set(key, n + 1);
      return { seat, k, r, c, n };
    }),
  );
  return (
    <GameFrame className="ludo" {...frame} scores={s.pieces.map((ps) => ps.filter((x) => x === GOAL).length)} unit={`/${PIECES}`} hint={s.die === null ? "サイコロを振ってね" : "動かす駒を選んでね"}>
      <p className="kit-msg" aria-live="polite">
        {message}
      </p>
      <svg className="ld-board" viewBox="0 0 15 15" role="img" aria-label="ルドーの盤">
        <rect x={0} y={0} width={15} height={15} rx={0.4} fill="#fffaf0" />
        {[0, 1, 2, 3].map((k) => {
          const seat = seatOfCorner(k);
          const cls = seat >= 0 ? `seat-c${seat}` : "is-off";
          const [r0, c0] = rot([0, 0], k);
          const [r1, c1] = rot([5, 5], k);
          return (
            <g key={k} className={cls}>
              <rect className="ld-base" x={Math.min(c0, c1) + 0.1} y={Math.min(r0, r1) + 0.1} width={5.8} height={5.8} rx={0.5} />
              {HOME.map((h, i) => {
                const [r, c] = rot(h, k);
                return <rect key={i} className="ld-home" x={c} y={r} width={1} height={1} />;
              })}
              {(() => {
                const [r, c] = PATH[k * 13];
                return <rect className="ld-start" x={c} y={r} width={1} height={1} />;
              })()}
            </g>
          );
        })}
        {PATH.map(([r, c], i) => (
          <g key={i}>
            <rect className="ld-cell" x={c} y={r} width={1} height={1} />
            {SAFE.has(i) && i % 13 !== 0 && (
              <text x={c + 0.5} y={r + 0.72} className="ld-star">
                ★
              </text>
            )}
          </g>
        ))}
        <rect x={6} y={6} width={3} height={3} fill="#26324f" />
        {tokens.map(({ seat, k, r, c, n }) => {
          const can = seat === s.turn && movable.has(k);
          return (
            <g key={`${seat}-${k}`} className={`seat-c${seat}` + (can ? " ld-can" : "")} onClick={can ? () => onAction({ type: "move", piece: k }) : undefined} role={can ? "button" : undefined} aria-label={can ? `${k + 1}番の駒を動かす` : undefined}>
              {can && <circle cx={c + 0.5 + n * 0.18} cy={r + 0.5 - n * 0.18} r={0.5} className="ld-glow" />}
              <circle cx={c + 0.5 + n * 0.18} cy={r + 0.5 - n * 0.18} r={0.36} className="ld-piece" />
            </g>
          );
        })}
      </svg>
      <div className="ld-dice">
        <span className="ld-die">{s.die !== null ? <Die value={s.die} size={44} /> : last && last.seat === s.turn && last.piece === null ? <Die value={last.die} size={44} /> : null}</span>
        <button type="button" className="kit-btn is-primary" style={{ minWidth: 160, visibility: myTurn && s.die === null ? "visible" : "hidden" }} onClick={() => onAction({ type: "roll" })}>
          振る
        </button>
      </div>
    </GameFrame>
  );
}

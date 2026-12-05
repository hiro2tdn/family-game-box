import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { canPut, capOf, cellsOf, G, isOver, type ChainAction, type ChainState } from "./rules";

function Orbs({ n, cap }: { n: number; cap: number }) {
  const pos = [
    [50, 50],
    [35, 50, 65, 50],
    [50, 32, 34, 62, 66, 62],
    [35, 35, 65, 35, 35, 65, 65, 65],
  ][Math.min(n, 4) - 1];
  return (
    <svg viewBox="0 0 100 100" width="84%" height="84%" aria-hidden="true">
      {Array.from({ length: n }, (_, k) => (
        <circle key={k} cx={pos[k * 2]} cy={pos[k * 2 + 1]} r="15" fill="var(--seat)" stroke="#26324f" strokeWidth="4" opacity={n === cap - 1 ? 1 : 0.85} />
      ))}
    </svg>
  );
}

export function Board(props: BoardProps<ChainState, ChainAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  return (
    <GameFrame className="chain" {...frame} scores={Array.from({ length: s.players }, (_, p) => (s.out[p] ? "おしまい" : cellsOf(s, p)))} unit="マス" hint="たまをおくマスをえらんでね">
      <p className="kit-msg">{s.blasts ? `ばくはつ ${s.blasts}回！` : "あいているマスか、自分の色のマスにおけます"}</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="78cqh"
        cell={(i) => ({
          seat: s.owner[i],
          can: myTurn && canPut(s, s.turn, i),
          className: (s.owner[i] >= 0 && s.count[i] === capOf(i) - 1 ? "is-dark" : "") + (s.last === i ? " is-last" : ""),
          content: s.count[i] > 0 ? <Orbs n={s.count[i]} cap={capOf(i)} /> : null,
          label: `たま ${s.count[i]}こ`,
        })}
        onCell={(at) => props.onAction({ type: "put", at })}
      />
      <p className="kit-sub">こい色のマスは、あと1つでばくはつ</p>
    </GameFrame>
  );
}

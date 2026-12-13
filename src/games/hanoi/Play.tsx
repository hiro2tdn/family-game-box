import { useRef, useState } from "react";
import { TimeBar, useTimeLimit, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { BEST, canMove, DISKS, move, PEGS, solved, startTowers, TIME } from "./rules";
import "./style.css";

const DISK_COLORS = ["#d4463c", "#ec9a22", "#f2c230", "#3a9a5c", "#3f7fc8", "#8a5cc8"];

export function Play({ onDone }: ChallengePlayProps) {
  const [t, setT] = useState(startTowers);
  const [held, setHeld] = useState<number | null>(null);
  const [moves, setMoves] = useState(0);
  const sent = useRef(false);
  const finish = (v: number) => {
    if (!sent.current) {
      sent.current = true;
      onDone(v);
    }
  };
  const done = solved(t);
  const left = useTimeLimit(TIME, () => finish(TIME + 30), !done);
  const tap = (peg: number) => {
    if (done) return;
    if (held === null) {
      if (t[peg].length) setHeld(peg);
      return;
    }
    if (held === peg || !canMove(t, held, peg)) {
      setHeld(t[peg].length && held !== peg ? peg : null);
      return;
    }
    const next = move(t, held, peg);
    setT(next);
    setHeld(null);
    setMoves(moves + 1);
    if (solved(next)) setTimeout(() => finish(Math.round((TIME - left) * 10) / 10), 600);
  };
  return (
    <>
      <TimeBar left={left} total={TIME} />
      <p className="kit-sub">{done ? `できた！（${moves}回）` : `動かした回数 ${moves}　（一番少なくて ${BEST}回）`}</p>
      <div className="hn-stage">
        {Array.from({ length: PEGS }, (_, peg) => (
          <button
            key={peg}
            type="button"
            className={"hn-peg" + (held === peg ? " is-held" : "") + (held !== null && canMove(t, held, peg) ? " can" : "") + (peg === PEGS - 1 ? " is-goal" : "")}
            onClick={() => tap(peg)}
            aria-label={`${peg + 1}本目の棒`}
          >
            <span className="hn-pole" aria-hidden />
            {t[peg].map((d, k) => (
              <span
                key={d}
                className={"hn-disk" + (held === peg && k === t[peg].length - 1 ? " is-up" : "")}
                style={{ width: `${30 + (d / DISKS) * 64}%`, background: DISK_COLORS[(d - 1) % DISK_COLORS.length] }}
              />
            ))}
          </button>
        ))}
      </div>
      <p className="kit-sub">{held === null ? "動かす円盤の棒をタッチ" : "置く棒をタッチ"}</p>
    </>
  );
}

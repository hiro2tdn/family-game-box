import { useEffect, useMemo, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { TimeBar, useClock } from "../../platform/ui/ChallengeBoard";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { isOver, pointsOf, puzzleOf, SIZE, TIME, type WordsearchAction, type WordsearchState } from "./rules";

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<WordsearchState, WordsearchAction>) {
  const over = isOver(s);
  const pz = useMemo(() => puzzleOf(s.seed), [s.seed]);
  const me = disabled ? null : myPlayer;
  const fresh = s.owner.every((o) => o < 0) && s.done.every((d) => !d);
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && me !== null, () => setGo(true));
  const ready = go || !fresh;
  const t = useClock(ready && !over);
  const mine = me !== null && !s.done[me];
  const can = ready && !over && mine && t < TIME;
  const stopped = useRef(false);
  useEffect(() => {
    if (ready && !over && mine && t >= TIME && !stopped.current) {
      stopped.current = true;
      onAction({ type: "stop" });
    }
  });
  const [first, setFirst] = useState<number | null>(null);
  const [miss, setMiss] = useState(false);
  const ownerOf = new Map<number, number>();
  pz.words.forEach((w, i) => s.owner[i] >= 0 && w.cells.forEach((c) => ownerOf.set(c, s.owner[i])));
  const tap = (i: number) => {
    if (first === null) return setFirst(i);
    const hit = pz.words.findIndex((w, k) => s.owner[k] < 0 && w.cells[0] === first && w.cells[w.cells.length - 1] === i);
    setFirst(null);
    setMiss(hit < 0);
    if (hit >= 0) onAction({ type: "find", word: hit });
  };
  return (
    <GameFrame
      className="wordsearch"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : s.done.flatMap((d, p) => (d ? [] : [p]))}
      scores={pointsOf(s)}
      unit="点"
      hint={can ? "言葉を探してね" : "ほかの人を待っています"}
      countdown={{ count, note: "同じマスの言葉を取り合います" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <TimeBar left={TIME - t} total={TIME} />
      <div className="kit-row ws-words">
        {pz.words.map((w, k) => (
          <span key={w.word} className={"ws-word" + (s.owner[k] >= 0 ? ` is-found seat-c${s.owner[k]}` : "")}>
            {w.word}
          </span>
        ))}
      </div>
      <GridBoard
        cols={SIZE}
        rows={SIZE}
        fit="56cqh"
        cell={(i) => {
          const o = ownerOf.get(i);
          return {
            can,
            className: i === first ? "is-last" : o !== undefined ? `ws-taken seat-c${o}` : "",
            content: pz.grid[i],
            label: pz.grid[i],
          };
        }}
        onCell={tap}
      />
      <p className="kit-sub">{!can ? "\u00a0" : first === null ? (miss ? "違うみたい。最初の文字をタッチ" : "最初の文字をタッチ") : "最後の文字をタッチ"}</p>
    </GameFrame>
  );
}

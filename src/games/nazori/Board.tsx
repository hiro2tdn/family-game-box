import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import type { BoardProps } from "../../platform/types";
import { TimeBar, useClock } from "../../platform/ui/ChallengeBoard";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { DICTS } from "./words";
import { findable, isNext, isOver, isWord, MAX_LEN, meaningOf, MISS, pointsOf, sideOf, TIME, wordOf, type NazoriAction, type NazoriState } from "./rules";

const LANG_WORDS = { ja: "言葉", en: "英語の言葉", zh: "中国語の言葉" } as const;

/** マスの真ん中からこの割合までに指が入ったら、そのマスをなぞったことにする（角をかすっても取らない） */
const HIT = 0.45;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<NazoriState, NazoriAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const fresh = s.found.length === 0 && s.tick === 0 && s.done.every((d) => !d);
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

  // 1秒ごとに、始まってからの秒を送る（CPU は1秒に1回だけ考える）
  const sec = Math.min(TIME, Math.floor(t));
  const sent = useRef(0);
  useEffect(() => {
    if (ready && !over && mine && sec > sent.current && sec > s.tick) {
      sent.current = sec;
      onAction({ type: "tick", t: sec });
    }
  });

  const [path, setPath] = useState<number[]>([]);
  const [note, setNote] = useState("");
  // 今の盤で取れる言葉の残り（文字数ごと）
  const left = useMemo(() => findable(s.lang, s.grid, s.found), [s.lang, s.grid, s.found]);
  const byLen = new Map<number, number>();
  for (const w of left) byLen.set([...w].length, (byLen.get([...w].length) ?? 0) + 1);
  const lens = [...byLen].sort((a, b) => a[0] - b[0]);
  // 新しい盤になったら知らせる
  const boards = useRef(s.boards);
  useEffect(() => {
    if (s.boards !== boards.current) {
      boards.current = s.boards;
      setNote("新しい盤になりました");
    }
  }, [s.boards]);
  const box = useRef<HTMLDivElement>(null);
  // 見つけた言葉は後ろに足していき、一番新しい言葉が見えるように下まで送る
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [s.found.length]);
  const n = sideOf(s.grid);
  const cellAt = (e: RPointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return -1;
    const x = ((e.clientX - r.left) / r.width) * n;
    const y = ((e.clientY - r.top) / r.height) * n;
    const c = Math.floor(x);
    const row = Math.floor(y);
    if (c < 0 || row < 0 || c >= n || row >= n) return -1;
    if (Math.hypot(x - c - 0.5, y - row - 0.5) > HIT) return -1;
    return row * n + c;
  };
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (!can) return;
    const i = cellAt(e);
    if (i < 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setNote("");
    setPath([i]);
  };
  const move = (e: RPointerEvent) => {
    if (!path.length) return;
    const i = cellAt(e);
    if (i < 0 || i === path[path.length - 1]) return;
    if (i === path[path.length - 2]) return setPath(path.slice(0, -1)); // 1つ戻る
    if (path.includes(i) || !isNext(path[path.length - 1], i, n) || path.length >= MAX_LEN) return;
    setPath([...path, i]);
  };
  const up = () => {
    if (!path.length) return;
    const word = wordOf(s.grid, path);
    setPath([]);
    if (path.length < 2) return;
    // 短すぎるなぞり方は送らない（お手付きにしない）
    if (path.length < DICTS[s.lang].min) return setNote(`${DICTS[s.lang].min}文字から言葉になります`);
    if (!isWord(s.lang, word)) {
      setNote(`「${word}」はない言葉　お手付き −${MISS}点`);
      onAction({ type: "trace", cells: path });
      return;
    }
    if (s.found.some((f) => f.word === word)) return setNote(`「${word}」はもう見つかっています`);
    const m = meaningOf(s.lang, word);
    setNote(`${word}${m ? ` ＝ ${m}` : ""}　${path.length}点！`);
    onAction({ type: "trace", cells: path });
  };

  const center = (i: number) => `${((i % n) + 0.5) * (100 / n)},${(Math.floor(i / n) + 0.5) * (100 / n)}`;
  const trace = path.length ? wordOf(s.grid, path) : "";
  return (
    <GameFrame
      className="nazori"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : s.done.flatMap((d, p) => (d ? [] : [p]))}
      scores={pointsOf(s)}
      unit="点"
      hint={can ? `となりの文字をなぞって${LANG_WORDS[s.lang]}を作ってね` : "ほかの人を待っています"}
      countdown={{ count, note: "同じマスで言葉を取り合います" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <TimeBar left={TIME - t} total={TIME} />
      <p className="nz-left">
        残り<b>{left.length}</b>個<span>{lens.map(([len, c]) => `${len}字×${c}`).join(" ")}</span>
      </p>
      <p className={"nz-trace" + (myPlayer !== null && myPlayer >= 0 ? ` seat-c${myPlayer}` : "") + ([...(trace || note)].length > 15 ? " is-long" : "")}>{trace || note || "\u00a0"}</p>
      <div
        ref={box}
        className={`nz-grid nz-${s.lang}` + (can ? " can" : "")}
        style={{ "--n": n } as CSSProperties}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setPath([])}
      >
        {s.grid.map((ch, i) => (
          <div
            key={`${i}-${s.changed.includes(i) ? s.found.length : 0}`}
            className={"nz-cell" + (path.includes(i) ? " is-on" : "") + (s.changed.includes(i) ? " is-new" : "")}
            aria-label={ch}
          >
            {ch}
          </div>
        ))}
        <svg className="nz-line" viewBox="0 0 100 100" aria-hidden="true">
          {path.length > 1 && <polyline points={path.map(center).join(" ")} />}
        </svg>
      </div>
      <div className="nz-found" ref={list}>
        {s.found.map((f) => (
          <span key={f.word} className={`nz-word seat-c${f.seat}`}>
            {f.word}
            {meaningOf(s.lang, f.word) && <small>{meaningOf(s.lang, f.word)}</small>}
          </span>
        ))}
      </div>
    </GameFrame>
  );
}

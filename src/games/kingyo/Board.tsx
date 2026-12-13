import { useEffect, useMemo, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { TimeBar, useClock } from "../../platform/ui/ChallengeBoard";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { fishAt, fishOf, isOver, POI, pointsOf, R, TIME, type KingyoAction, type KingyoState } from "./rules";

const COLORS = ["#e0553c", "#26324f", "#e8b923"];

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<KingyoState, KingyoAction>) {
  const over = isOver(s);
  const fish = useMemo(() => fishOf(s.seed), [s.seed]);
  const me = disabled ? null : myPlayer;
  // 始めは共通の 3・2・1（まだ誰もすくっていないときだけ）
  const fresh = s.last === null;
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && me !== null, () => setGo(true));
  const ready = go || !fresh;
  const t = useClock(ready && !over);
  const myPoi = me !== null ? s.poi[me] : 0;
  const canScoop = ready && !over && me !== null && myPoi > 0 && t < TIME;
  // 時間切れ：自分のポイを使いきったことにする
  const stopped = useRef(false);
  useEffect(() => {
    if (ready && !over && me !== null && myPoi > 0 && t >= TIME && !stopped.current) {
      stopped.current = true;
      onAction({ type: "stop" });
    }
  });
  const [splash, setSplash] = useState<{ x: number; y: number; ok: boolean; k: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const scoop = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canScoop || !svg.current) return;
    const r = svg.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 120;
    const hit = fish.findIndex((f, i) => s.owner[i] < 0 && Math.hypot(fishAt(f, t).x - x, fishAt(f, t).y - y) <= R);
    setSplash({ x, y, ok: hit >= 0, k: (splash?.k ?? 0) + 1 });
    onAction({ type: "scoop", fish: hit >= 0 ? hit : null });
  };
  const last = s.last;
  let msg = "";
  if (over) msg = "おしまい！";
  else if (last && last.seat === me && last.fish !== null && !last.got) msg = "先に取られた！";
  else if (last && last.got && last.fish !== null) msg = `${playerLabels[last.seat]}がすくった！`;
  else if (myPoi <= 0 && me !== null) msg = "ポイがやぶれた！";
  return (
    <GameFrame
      className="kingyo"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : s.poi.flatMap((n, p) => (n > 0 ? [p] : []))}
      scores={pointsOf(s)}
      unit="点"
      notes={s.poi.map((n) => (over ? undefined : `ポイ${n}`))}
      hint={canScoop ? "きんぎょをタップ！" : "ほかの人を待っています"}
      countdown={{ count, note: "同じ池のきんぎょを取り合います" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <TimeBar left={TIME - t} total={TIME} />
      <p className="kit-sub">
        ポイ 残り {myPoi} / {POI}
      </p>
      <svg
        ref={svg}
        viewBox="0 0 100 120"
        style={{ height: "52cqh", maxWidth: "92cqw", aspectRatio: "100 / 120", background: "#7cc0e8", borderRadius: "50%", border: "4px solid #3f7fc8", touchAction: "none" }}
        onPointerDown={scoop}
        aria-label="池"
      >
        {fish.map((f, i) => {
          if (s.owner[i] >= 0) return null;
          const p = fishAt(f, t);
          const dir = Math.cos(f.w * t + f.p) * f.w >= 0 ? 1 : -1;
          const c = COLORS[f.kind];
          return (
            <g key={i} transform={`translate(${p.x} ${p.y}) scale(${dir} 1)`}>
              <path d="M-9 0 L-14 -5 L-14 5z" fill={c} stroke={f.kind === 2 ? "#26324f" : "none"} strokeWidth="0.6" />
              <ellipse rx="8" ry="5" fill={c} stroke={f.kind === 2 ? "#26324f" : "none"} strokeWidth="0.6" />
              <circle cx="4" cy="-1.5" r="1.2" fill="#fff" />
            </g>
          );
        })}
        {splash && <circle key={splash.k} cx={splash.x} cy={splash.y} r={R} fill="none" stroke={splash.ok ? "#fff" : "#26324f"} strokeWidth="1.5" strokeDasharray="2 2" />}
      </svg>
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
    </GameFrame>
  );
}

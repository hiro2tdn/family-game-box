import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { FUSE_MAX, FUSE_MIN, isOver, MAX_PRESS, type BombAction, type BombState } from "./rules";
import "./style.css";

/** 爆弾の絵（boom なら爆発の絵）。押した回数が多いほど、導火線の火が赤くなる */
function BombArt({ boom, heat }: { boom: boolean; heat: number }) {
  const ink = "#26324f";
  return (
    <svg viewBox="0 0 120 120" className="bm-art" aria-hidden>
      {boom ? (
        <g transform="translate(60 64)">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M0 -14 L7 -52 L-7 -52 Z" transform={`rotate(${i * 30})`} fill={i % 2 ? "#f2c230" : "#f08a3c"} />
          ))}
          <circle r="22" fill="#fff3c4" />
        </g>
      ) : (
        <>
          <path d="M74 34 Q 86 18, 98 22" fill="none" stroke="#8a6a4a" strokeWidth="4" strokeLinecap="round" />
          <circle cx="99" cy="21" r={5 + heat * 4} fill={heat > 0.6 ? "#e0443a" : "#f2a53c"} className="bm-spark" />
          <rect x="62" y="30" width="18" height="12" rx="3" fill="#56607a" stroke={ink} strokeWidth="2.5" transform="rotate(35 71 36)" />
          <circle cx="56" cy="70" r="38" fill="#3b4258" stroke={ink} strokeWidth="3" />
          <circle cx="56" cy="70" r="36.5" fill="url(#g-ball)" />
          <ellipse cx="42" cy="56" rx="9" ry="13" fill="#fff" opacity="0.25" transform="rotate(30 42 56)" />
        </>
      )}
    </svg>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<BombState, BombAction>) {
  const over = isOver(s);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : s.turn);
  const heat = Math.max(0, Math.min(1, (s.presses - FUSE_MIN + 2) / (FUSE_MAX - FUSE_MIN + 2)));
  return (
    <GameFrame className="bomb" {...frame} scores={s.scores} unit="点" hint={`1〜${MAX_PRESS}回押して渡してね（1回で1点）`}>
      <p className="kit-sub">
        爆弾 {Math.min(s.bomb + 1, s.bombs)} / {s.bombs}
      </p>
      <p className={"kit-msg bm-log" + (s.boom ? " is-boom" : "")} aria-live="polite">{s.log}</p>
      <BombArt boom={s.boom && s.presses === 0} heat={heat} />
      <p className="bm-count">
        押した回数 <b>{s.presses}</b>回
      </p>
      <p className="kit-sub">
        {FUSE_MIN}〜{FUSE_MAX}回目のどこかで爆発
      </p>
      <div className="bm-turn" aria-label="この番に押した回数">
        {Array.from({ length: MAX_PRESS }, (_, k) => (
          <span key={k} className={"bm-dot" + (k < s.turnPresses ? " is-on" : "")} />
        ))}
      </div>
      <div className="bm-buttons">
        <button type="button" className="kit-btn bm-pass" disabled={!myTurn || s.turnPresses < 1} onClick={() => onAction({ type: "pass" })}>
          渡す
        </button>
        <button type="button" className="bm-press" disabled={!myTurn || s.turnPresses >= MAX_PRESS} onClick={() => onAction({ type: "press" })}>
          ポチッ
        </button>
      </div>
    </GameFrame>
  );
}

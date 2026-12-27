import { memo, useCallback, useRef, useState, type ReactNode } from "react";
import { othersOf } from "../../platform/kit/party";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { useStartCountdown } from "../../platform/ui/useTimedRound";
import { CastleArt, CoinIcon, EnemyArt, HeartIcon, TowerArt } from "./art/Art";
import {
  alive, CELL, clockText, COLS, ENEMIES, isOut, isOver, PATHS, placeAt, rangeOf, ROWS, sellPrice, TIME_LIMIT, TOWERS, upgradeCost,
  type Field, type TowerAction, type TowerState,
} from "./rules";
import "./style.css";
import { useTowerClock } from "./useTowerClock";

/** 二度押しとみなす時間（ミリ秒） */
const DOUBLE_TAP_MS = 350;
/** 1マスの大きさ（絵の中） */
const S = 10;
/** 道のりの単位から、絵の中の場所へ */
const at = (v: number) => (v / CELL) * S + S / 2;
const cellX = (c: number) => (c % COLS) * S + S / 2;
const cellY = (c: number) => Math.floor(c / COLS) * S + S / 2;

type SendAction = (make: (at: number) => TowerAction) => void;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<TowerState, TowerAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const seat = myPlayer ?? 0;
  const { count, ready } = useStartCountdown(s.tick === 0, me !== null);
  const { state, part, now } = useTowerClock(s, ready && !over && me !== null, me, (t) => onAction({ type: "tick", at: t }));

  /** 大きく見ている陣地と、選んでいるマス（自分の陣地のとき） */
  const [watching, setWatching] = useState<number | null>(null);
  const [cell, setCell] = useState<number | null>(null);
  const shown = watching ?? seat;
  const mine = state.fields[seat];
  const field = state.fields[shown];
  const playing = me !== null && ready && !over && !isOut(mine);
  const selected = watching === null && playing ? cell : null;
  const others = othersOf(s.players, seat);

  /** 下のボタンが敵を送るボタンに変わったときに押した場所と時刻（塔のボタンの二度押しで、同じ場所の敵を送ってしまわないように） */
  const closed = useRef({ slot: -1, time: 0 });
  const close = (slot: number) => {
    closed.current = { slot, time: performance.now() };
    setCell(null);
  };
  const live = useRef({ playing, watching });
  live.current = { playing, watching };
  const pickCell = useCallback((c: number | null) => {
    if (live.current.playing && live.current.watching === null) setCell((old) => (old === c ? null : c));
  }, []);
  const send: SendAction = (make) => {
    if (playing) onAction(make(now()));
  };

  let banner = "";
  if (over) banner = "おしまい！";
  else if (isOut(field)) banner = "アウト！";
  const tower = selected === null ? undefined : mine.towers.find((t) => t.cell === selected);
  let hint = "塔を建てて、敵を送ろう";
  if (!playing) hint = over ? "" : "ほかの人を待っています";
  else if (watching !== null) hint = `${playerLabels[watching]}の陣地を見ています`;
  else if (tower) hint = "強くするか、売るかを選ぶ";
  else if (selected !== null) hint = "建てる塔を選ぶ";

  return (
    <GameFrame
      className="tower"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : alive(state)}
      notes={state.fields.map((f) => (isOut(f) ? "アウト" : `ハート${f.lives}`))}
      hint={hint}
      countdown={{ count, note: "塔で守りながら、敵を送って攻めよう" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="tw-top">
        <dl className="tw-stats">
          <div>
            <dt><HeartIcon />ハート</dt>
            <dd>{mine.lives}</dd>
          </div>
          <div>
            <dt><CoinIcon />コイン</dt>
            <dd>{mine.coins}</dd>
          </div>
          <div>
            <dt>収入</dt>
            <dd>+{mine.income}</dd>
          </div>
          <div>
            <dt>残り</dt>
            <dd>{clockText(Math.max(0, TIME_LIMIT - state.tick))}</dd>
          </div>
        </dl>
        {others.map((p) => (
          <button
            key={p}
            type="button"
            className={`tw-other seat-c${p}` + (watching === p ? " is-on" : "")}
            aria-pressed={watching === p}
            aria-label={`${playerLabels[p]}の陣地を見る`}
            onClick={() => {
              setCell(null);
              setWatching(watching === p ? null : p);
            }}
          >
            <Mini map={state.map} field={state.fields[p]} seat={p} />
            <span className="tw-other-name">{playerLabels[p]}</span>
          </button>
        ))}
      </div>
      <svg viewBox={`0 0 ${COLS * S} ${ROWS * S}`} className={`tw-board seat-c${shown}` + (isOut(field) ? " is-out" : "")} role="group" aria-label={`${playerLabels[shown]}の陣地`}>
        <Ground map={state.map} seat={shown} />
        <FieldView field={field} map={state.map} tick={state.tick} part={part} selected={selected} />
        <Cells map={state.map} onPick={pickCell} />
        {banner && (
          <text x={(COLS * S) / 2} y={(ROWS * S) / 2 + 3} textAnchor="middle" className="tw-banner">
            {banner}
          </text>
        )}
      </svg>
      <div className="tw-panel">
        {tower ? (
          <>
            <div className="tw-card tw-info">
              <Pic><TowerArt kind={tower.kind} level={tower.level} /></Pic>
              <b>{TOWERS[tower.kind].name}</b>
              <span>強さ{tower.level + 1}</span>
            </div>
            <UpgradeButton cost={upgradeCost(tower)} coins={mine.coins} onClick={() => send((t) => ({ type: "upgrade", at: t, cell: tower.cell }))} />
            <button
              type="button"
              className="kit-btn tw-card"
              onClick={() => {
                send((t) => ({ type: "sell", at: t, cell: tower.cell }));
                close(2);
              }}
            >
              <b>売る</b>
              <Price value={sellPrice(tower)} plus />
            </button>
            <button type="button" className="kit-btn tw-card" onClick={() => close(3)}>
              <b>閉じる</b>
            </button>
          </>
        ) : selected !== null ? (
          TOWERS.map((k, kind) => (
            <button
              key={`t${kind}`}
              type="button"
              className="kit-btn tw-card"
              disabled={mine.coins < k.cost}
              onClick={() => {
                send((t) => ({ type: "build", at: t, cell: selected, kind }));
                close(kind);
              }}
            >
              <Pic><TowerArt kind={kind} /></Pic>
              <b>{k.name}</b>
              <span>{k.note}</span>
              <Price value={k.cost} />
            </button>
          ))
        ) : (
          ENEMIES.map((k, kind) => (
            <button
              key={`e${kind}`}
              type="button"
              className="kit-btn tw-card is-send"
              aria-label={`${k.name}を送る（${k.cost}コイン）`}
              disabled={!playing || mine.coins < k.cost || state.tick < mine.sendReady[kind]}
              onClick={() => {
                const { slot, time } = closed.current;
                if (slot === kind && performance.now() - time < DOUBLE_TAP_MS) return;
                send((t) => ({ type: "send", at: t, kind }));
              }}
            >
              <Pic><EnemyArt kind={kind} /></Pic>
              <b>{k.name}</b>
              <span>収入+{k.income}</span>
              <Price value={k.cost} />
            </button>
          ))
        )}
      </div>
    </GameFrame>
  );
}

function UpgradeButton({ cost, coins, onClick }: { cost: number | null; coins: number; onClick: () => void }) {
  return (
    <button type="button" className="kit-btn tw-card" disabled={cost === null || coins < cost} onClick={onClick}>
      <b>強くする</b>
      {cost === null ? <span>一番強い</span> : <Price value={cost} />}
    </button>
  );
}

const Pic = ({ children }: { children: ReactNode }) => (
  <svg viewBox="-5 -5 10 10" className="tw-pic" aria-hidden="true">
    {children}
  </svg>
);
const Price = ({ value, plus }: { value: number; plus?: boolean }) => (
  <span className="tw-price">
    <CoinIcon />
    {plus ? `+${value}` : value}
  </span>
);

const pathPoints = (map: number) => PATHS[map].map((c) => `${cellX(c)},${cellY(c)}`).join(" ");
/** 入り口（上の端から道に入る） */
const entry = (map: number) => `${cellX(PATHS[map][0])},0 `;

/** 地面・道・お城（動かない） */
const Ground = memo(function Ground({ map, seat }: { map: number; seat: number }) {
  const path = PATHS[map];
  const goal = path[path.length - 1];
  const points = entry(map) + pathPoints(map);
  return (
    <>
      <rect width={COLS * S} height={ROWS * S} rx="3" fill="#a9d68a" />
      {Array.from({ length: COLS * ROWS }, (_, c) =>
        path.includes(c) ? null : (
          <rect key={c} x={(c % COLS) * S + 0.6} y={Math.floor(c / COLS) * S + 0.6} width={S - 1.2} height={S - 1.2} rx="1.8" fill="#bfe3a2" stroke="#93c574" strokeWidth="0.3" />
        ),
      )}
      <polyline points={points} fill="none" stroke="#b98d58" strokeWidth="8.4" strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={points} fill="none" stroke="#ecd3a4" strokeWidth="7.2" strokeLinejoin="round" strokeLinecap="round" />
      <g transform={`translate(${cellX(goal)} ${cellY(goal)})`}>
        <CastleArt color={`var(--seat${seat})`} />
      </g>
    </>
  );
});

/** 押せるマス（道のほか）。道やお城を押すと、選んだマスをやめる */
const Cells = memo(function Cells({ map, onPick }: { map: number; onPick: (cell: number | null) => void }) {
  return (
    <>
      {Array.from({ length: COLS * ROWS }, (_, c) => {
        const box = { x: (c % COLS) * S, y: Math.floor(c / COLS) * S, width: S, height: S, fill: "transparent" };
        if (PATHS[map].includes(c)) return <rect key={c} {...box} onClick={() => onPick(null)} />;
        return <rect key={c} {...box} role="button" aria-label={`${(c % COLS) + 1}列目${Math.floor(c / COLS) + 1}段目のマス`} className="tw-cell" onClick={() => onPick(c)} />;
      })}
    </>
  );
});

/** 塔・敵・攻撃 */
function FieldView({ field, map, tick, part, selected }: { field: Field; map: number; tick: number; part: number; selected: number | null }) {
  const pick = selected === null ? undefined : field.towers.find((t) => t.cell === selected);
  return (
    <g pointerEvents="none">
      {selected !== null && (
        <rect x={(selected % COLS) * S + 0.6} y={Math.floor(selected / COLS) * S + 0.6} width={S - 1.2} height={S - 1.2} rx="1.8" fill="#fff1bf" stroke="#f0b400" strokeWidth="0.9" />
      )}
      {field.towers.map((t) => (
        <g key={t.cell} transform={`translate(${cellX(t.cell)} ${cellY(t.cell)})`}>
          <TowerArt kind={t.kind} level={t.level} />
        </g>
      ))}
      {field.enemies.map((e) => {
        const speed = ENEMIES[e.kind].speed;
        const slow = tick < e.slow;
        const p = placeAt(map, e.d + (slow ? speed / 2 : speed) * part);
        return (
          <g key={e.id} transform={`translate(${at(p.x).toFixed(2)} ${at(p.y).toFixed(2)})`}>
            {slow && <circle r="3" fill="#8fdcf5" opacity="0.6" />}
            <EnemyArt kind={e.kind} />
            {e.from >= 0 && <circle cx="2.4" cy="-2.6" r="1" fill={`var(--seat${e.from})`} stroke="#26324f" strokeWidth="0.35" />}
            {e.hp < e.max && (
              <>
                <rect x="-2.6" y="-4.6" width="5.2" height="0.9" rx="0.4" fill="#26324f" />
                <rect x="-2.4" y="-4.4" width={(4.8 * e.hp) / e.max} height="0.5" rx="0.25" fill="#ff7a59" />
              </>
            )}
          </g>
        );
      })}
      {field.towers.map((t) => {
        const age = tick + part - t.shot;
        return age < 3 ? <Shot key={t.cell} kind={t.kind} x1={cellX(t.cell)} y1={cellY(t.cell) - 2} x2={at(t.x)} y2={at(t.y)} f={Math.max(0, age / 3)} /> : null;
      })}
      {pick && <circle cx={cellX(pick.cell)} cy={cellY(pick.cell)} r={(rangeOf(pick.kind, pick.level) / CELL) * S} fill="rgba(255,255,255,0.18)" stroke="#fff" strokeWidth="0.5" strokeDasharray="1.6 1.2" />}
    </g>
  );
}

/** 攻撃の見た目。f は 0（撃った）〜1（消える） */
function Shot({ kind, x1, y1, x2, y2, f }: { kind: number; x1: number; y1: number; x2: number; y2: number; f: number }) {
  const fade = 1 - f;
  if (kind === 0) {
    const g = Math.max(0, f - 0.4);
    return <line x1={x1 + (x2 - x1) * g} y1={y1 + (y2 - y1) * g} x2={x1 + (x2 - x1) * f} y2={y1 + (y2 - y1) * f} stroke="#26324f" strokeWidth="0.8" strokeLinecap="round" />;
  }
  if (kind === 1) return <circle cx={x2} cy={y2} r={3 + f * 6} fill="#ff9d3c" opacity={fade * 0.7} />;
  if (kind === 2) return <circle cx={x2} cy={y2} r={2 + f * 4} fill="none" stroke="#4fc3ea" strokeWidth="1.2" opacity={fade} />;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return <polyline points={`${x1},${y1} ${mx + 2},${my - 1} ${mx - 2},${my + 1} ${x2},${y2}`} fill="none" stroke="#fff3a0" strokeWidth="1.4" strokeLinejoin="round" opacity={fade} />;
}

/** ほかの人の陣地（小さい） */
function Mini({ map, field, seat }: { map: number; field: Field; seat: number }) {
  const goal = PATHS[map][PATHS[map].length - 1];
  return (
    <svg viewBox={`0 0 ${COLS * S} ${ROWS * S}`} className={"tw-mini" + (isOut(field) ? " is-out" : "")} aria-hidden="true">
      <rect width={COLS * S} height={ROWS * S} rx="6" fill="#a9d68a" />
      <polyline points={entry(map) + pathPoints(map)} fill="none" stroke="#ecd3a4" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={cellX(goal)} cy={cellY(goal)} r="5" fill={`var(--seat${seat})`} stroke="#26324f" strokeWidth="1.5" />
      {field.towers.map((t) => (
        <rect key={t.cell} x={cellX(t.cell) - 3.5} y={cellY(t.cell) - 3.5} width="7" height="7" rx="1.5" fill="#26324f" />
      ))}
      {field.enemies.map((e) => {
        const p = placeAt(map, e.d);
        return <circle key={e.id} cx={at(p.x)} cy={at(p.y)} r={e.kind === 3 ? 4 : 2.4} fill="#e0473d" />;
      })}
    </svg>
  );
}

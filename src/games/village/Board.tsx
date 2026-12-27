import { memo, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { BoardProps } from "../../platform/types";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { SeatFace } from "../../platform/ui/SeatFace";
import { CoinIcon, ItemArt, RubbleArt, UnitArt } from "./art/Art";
import { BATTLE_TICKS, LIGHTNING, brokenPercent, canAdd, CELL, HEAL, isEdge, isFlying, isFrozen, isSpell, isUnder, nearestEdge, nearestInside, SPELL_ROOM, spellCost, TICKS_PER_SEC, toGrid, UNIT_ROOM, unitCost, UNITS, type Army, type Side, type Unit } from "./battle";
import { autoArmy } from "./cpu";
import { ARMY_SECONDS, BUILD_SECONDS, isOver, type VillageAction, type VillageState } from "./rules";
import { SavedPanel } from "./SavedPanel";
import { loadVillages, saveVillages, type SavedVillages } from "./saved";
import "./style.css";
import { useBattleClock } from "./useBattleClock";
import {
  AIR_BOMB, AIRGUN, autoVillage, ARCHER_TOWER, BOMB_TRAP, CANNON, CASTLE, dirOf, EMPTY, fillVillage, GRID, isBuilding, isReady, isSweeper, isTrap, ITEMS, MORTAR, outward, put, restOf, SIZE, toCell, toCells, sweeperOf, SWEEPER, WALL, WIZARD_TOWER, type Village,
} from "./village";

type Props = BoardProps<VillageState, VillageAction>;
/** 1マスの大きさ（絵の中） */
const S = 10;
const at = (v: number) => (v / CELL) * S + S / 2;
const gx = (c: number) => (c % GRID) * S + S / 2;
const gy = (c: number) => Math.floor(c / GRID) * S + S / 2;
const rand = () => Math.random();

export function Board(props: Props) {
  const { phase } = props.state;
  if (phase === "build") return <BuildScreen {...props} />;
  if (phase === "army") return <ArmyScreen {...props} />;
  return <BattleScreen {...props} />;
}

/** 残り時間（秒）。running の間だけ数え、0 になったら onEnd を1回呼ぶ */
function useDeadline(seconds: number, running: boolean, onEnd: () => void): number {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  const over = left === 0 && running;
  useEffect(() => {
    if (over) end.current();
  }, [over]);
  return left;
}

/** 選んでいる途中のものを、少し間をおいて送る（画面を読み込み直しても残るように）。cancel は、決めたときに呼ぶ */
function useDraft(send: () => void) {
  const id = useRef(0);
  const latest = useRef(send);
  latest.current = send;
  useEffect(() => () => window.clearTimeout(id.current), []);
  return {
    later: () => {
      window.clearTimeout(id.current);
      id.current = window.setTimeout(() => latest.current(), 600);
    },
    cancel: () => window.clearTimeout(id.current),
  };
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

/** 上の段：相手の顔と名前と様子、右に残り時間 */
function Top({ seat, name, status, left, children }: { seat: number; name: string; status: string; left: string; children?: ReactNode }) {
  return (
    <div className="vl-top">
      <div className={`vl-foe seat-c${seat}` + (children ? " vl-rival" : "")}>
        <SeatFace seat={seat} />
        <span className="vl-foe-name">{name}</span>
        <span className="vl-foe-status">{status}</span>
      </div>
      <div className="vl-time">
        <span>残り</span>
        <b>{left}</b>
      </div>
      {children}
    </div>
  );
}

const frameOf = ({ playerLabels, myPlayer, disabled, onResign }: Props, over: boolean) => ({
  className: "village",
  hideChips: true,
  labels: playerLabels,
  myPlayer,
  turn: -1,
  canResign: !disabled && !over,
  onResign: () => myPlayer !== null && onResign(myPlayer),
});

const Pic = ({ children }: { children: ReactNode }) => (
  <svg viewBox="-5 -5 10 10" className="vl-pic" aria-hidden="true">
    {children}
  </svg>
);
const Price = ({ value }: { value: number }) => (
  <span className="vl-price">
    <CoinIcon />
    {value}
  </span>
);

// ---- ① 村作り ----

/** 選んで置くもの（城は、はじめから1つある。指で動かせる） */
const PALETTE = [CANNON, ARCHER_TOWER, MORTAR, AIRGUN, WIZARD_TOWER, SWEEPER, WALL, BOMB_TRAP, AIR_BOMB, EMPTY];

function BuildScreen(props: Props) {
  const { state: s, myPlayer, onAction, disabled, playerLabels } = props;
  const seat = myPlayer ?? 0;
  const foe = 1 - seat;
  const done = s.done[seat];
  const active = !disabled && myPlayer !== null && !done;
  const [draft, setDraft] = useState<Village>(s.villages[seat]);
  const [item, setItem] = useState<number>(CANNON);
  /** このスマホに覚えてある村と、それを選ぶ画面を開いているか */
  const [saved, setSaved] = useState(loadVillages);
  const [open, setOpen] = useState(false);
  const keep = (all: SavedVillages) => {
    // 覚えられなかったら、保存したように見せない
    if (saveVillages(all)) setSaved(all);
  };
  /** 指でなぞっている間に、最後に置いたマス */
  const last = useRef(-1);
  /** 今の村（なぞっている間、描き直しを待たずに続けて変えられるように） */
  const now = useRef(draft);
  /** 引っぱって動かしている施設：もとの村・もとのマス・今のマス */
  const [moving, setMoving] = useState<{ base: Village; from: number; to: number } | null>(null);
  const save = useDraft(() => active && onAction({ type: "village", village: draft, done: false }));
  const change = (v: Village) => {
    now.current = v;
    setDraft(v);
    save.later();
  };
  const finish = () => {
    if (!active) return;
    save.cancel();
    // 時間がきたとき、まだ置いていないものがあれば、空いているところに置く
    const whole = isReady(draft) ? draft : fillVillage(draft, rand);
    setDraft(whole);
    keep({ ...saved, last: whole });
    onAction({ type: "village", village: whole, done: true });
  };
  const left = useDeadline(BUILD_SECONDS, active, finish);

  const paint = (e: PointerEvent<SVGSVGElement>, start: boolean) => {
    if (!active || (!start && last.current < 0)) return;
    // 外側の1マスは、相手の部隊が出てくるところなので、置けない
    const at = cellOf(e);
    if (at === null || isEdge(at)) return;
    const cell = toCell(at);
    if (cell === last.current) return;
    last.current = cell;
    // 置いてある施設や罠から引っぱると、動かす（着いた先にあるものとは入れかえる）。動かさずに離したら、選んだものに置きかえる（送風機は向きを変える）
    if (start && item !== EMPTY && (isBuilding(now.current[cell]) || isTrap(now.current[cell]))) return setMoving({ base: now.current, from: cell, to: cell });
    if (moving) {
      const { base, from } = moving;
      setMoving({ base, from, to: cell });
      return change(base.map((x, c) => (c === cell ? base[from] : c === from ? base[cell] : x)));
    }
    const v = put(now.current, cell, item === SWEEPER ? sweeperOf(outward(cell, now.current.indexOf(CASTLE))) : item);
    if (v) change(v);
  };
  const release = (tap: boolean) => {
    last.current = -1;
    if (!moving) return;
    setMoving(null);
    const here = draft[moving.from];
    const v = tap && active && draft === moving.base ? put(draft, moving.from, isSweeper(here) ? sweeperOf(dirOf(here) + 1) : item) : null;
    if (v) change(v);
  };
  const kind = ITEMS[item];
  return (
    <GameFrame {...frameOf(props, false)} actors={[0, 1].filter((p) => !s.done[p])} hint={done ? `${playerLabels[foe]}を待っています` : isReady(draft) ? "置いた施設は、指で動かせます" : "施設を全部置こう"}>
      <Top seat={foe} name={playerLabels[foe]} status={s.done[foe] ? "村ができた！" : "村を作っています"} left={done ? "−" : clock(left)} />
      <svg
        viewBox={BOARD}
        className="vl-board is-paint"
        role="img"
        aria-label="自分の村"
        onPointerDown={(e) => {
          last.current = -1;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          paint(e, true);
        }}
        onPointerMove={(e) => paint(e, false)}
        onPointerUp={() => release(true)}
        onPointerCancel={() => release(false)}
      >
        <Outside />
        <Land village={draft} seat={seat} />
        {item === SWEEPER && draft.map((x, c) => isSweeper(x) && <WindArea key={c} cell={toGrid(c)} dir={dirOf(x)} />)}
        {moving && <rect x={gx(toGrid(moving.to)) - S / 2} y={gy(toGrid(moving.to)) - S / 2} width={S} height={S} rx="1.5" fill="none" stroke="#ffc21a" strokeWidth="1" />}
      </svg>
      <p className="vl-note">{item === EMPTY ? "消す：置いたものを外す。また別の場所に置ける" : `${kind.name}：${kind.note}`}</p>
      <div className="vl-palette">
        {PALETTE.map((k) => (
          <button key={k} type="button" className={"kit-btn vl-item" + (item === k ? " is-selected" : "")} aria-pressed={item === k} disabled={!active} onClick={() => setItem(k)}>
            <span className="vl-item-top">
              <Pic>{k === EMPTY ? <path d="M-3 -3 L3 3 M3 -3 L-3 3" stroke="#e0473d" strokeWidth="1.6" strokeLinecap="round" /> : <ItemArt kind={k} color={`var(--seat${seat})`} />}</Pic>
              {k !== EMPTY && <span className="vl-left">×{restOf(draft, k)}</span>}
            </span>
            <b>{k === EMPTY ? "消す" : ITEMS[k].name}</b>
          </button>
        ))}
      </div>
      <div className="vl-buttons is-build">
        <button type="button" className="kit-btn vl-build-btn" disabled={!active} onClick={() => change(autoVillage(rand))}>
          おまかせ
        </button>
        <button type="button" className="kit-btn vl-build-btn" disabled={!active} onClick={() => change(draft.map((x) => (x === CASTLE ? x : EMPTY)))}>
          全部外す
        </button>
        <button type="button" className="kit-btn vl-build-btn" disabled={!active} onClick={() => setOpen(true)}>
          保存した村
        </button>
        <button type="button" className="kit-btn vl-build-btn is-primary" disabled={!active || !isReady(draft)} onClick={finish}>
          完成
        </button>
      </div>
      {open && active && (
        <SavedPanel
          saved={saved}
          canSave={isReady(draft)}
          picture={(v) => (
            <svg viewBox={`${S} ${S} ${SIZE * S} ${SIZE * S}`} aria-hidden="true">
              <Land village={v} seat={seat} />
            </svg>
          )}
          onUse={(v) => {
            change(v);
            setOpen(false);
          }}
          onSave={(i, on) => keep({ ...saved, slots: saved.slots.map((v, k) => (k === i ? (on ? draft : null) : v)) })}
          onClose={() => setOpen(false)}
        />
      )}
    </GameFrame>
  );
}

// ---- ② 部隊選び ----

function ArmyScreen(props: Props) {
  const { state: s, myPlayer, onAction, disabled, playerLabels } = props;
  const seat = myPlayer ?? 0;
  const foe = 1 - seat;
  const done = s.done[seat];
  const active = !disabled && myPlayer !== null && !done;
  const [army, setArmy] = useState<Army>(s.armies[seat]);
  const [about, setAbout] = useState<number | null>(null);
  const save = useDraft(() => active && onAction({ type: "army", army, done: false }));
  const change = (a: Army) => {
    setArmy(a);
    save.later();
  };
  const finish = () => {
    if (!active) return;
    save.cancel();
    const some = army.some((n, k) => n > 0 && !isSpell(k)) ? army : autoArmy(s.villages[foe], rand);
    setArmy(some);
    onAction({ type: "army", army: some, done: true });
  };
  const left = useDeadline(ARMY_SECONDS, active, finish);
  const add = (k: number, n: number) => {
    if (n > 0 && !canAdd(army, k)) return;
    setAbout(k);
    change(army.map((x, i) => (i === k ? x + n : x)));
  };
  return (
    <GameFrame {...frameOf(props, false)} actors={[0, 1].filter((p) => !s.done[p])} hint={done ? `${playerLabels[foe]}を待っています` : "何で攻めるか決めよう"}>
      <Top seat={foe} name={`${playerLabels[foe]}の村`} status={s.done[foe] ? "準備できた！" : "攻め手を選んでいます"} left={done ? "−" : clock(left)}>
        <div className="vl-coins">
          <span>部隊</span>
          <b>{unitCost(army)}/{UNIT_ROOM}</b>
        </div>
        <div className="vl-coins is-spell">
          <span>魔法</span>
          <b>{spellCost(army)}/{SPELL_ROOM}</b>
        </div>
      </Top>
      <svg viewBox={BOARD} className="vl-board" role="img" aria-label={`${playerLabels[foe]}の村`}>
        <Outside />
        <Land village={s.villages[foe]} seat={foe} />
      </svg>
      <p className="vl-note">{about !== null && `${UNITS[about].name}：${UNITS[about].note}`}</p>
      <div className="vl-army">
        {UNITS.map((u, k) => (
          <div key={u.name} className={"vl-unit" + (army[k] > 0 ? " is-in" : "") + (isSpell(k) ? " is-spell" : "")}>
            <button type="button" className="kit-btn vl-unit-add" aria-label={`${u.name}を増やす`} disabled={!active || !canAdd(army, k)} onClick={() => add(k, 1)}>
              <span className="vl-item-top">
                <Pic><UnitArt kind={k} /></Pic>
                <Price value={u.cost} />
              </span>
              <b>{u.name}</b>
            </button>
            <button type="button" className="kit-btn vl-unit-less" aria-label={`${u.name}を減らす`} disabled={!active || army[k] === 0} onClick={() => add(k, -1)}>
              −
            </button>
            <span className="vl-unit-count">{army[k]}</span>
          </div>
        ))}
      </div>
      <div className="vl-buttons">
        <button type="button" className="kit-btn" disabled={!active} onClick={() => change(autoArmy(s.villages[foe], rand))}>
          おまかせ
        </button>
        <button type="button" className="kit-btn" disabled={!active} onClick={() => change(army.map(() => 0))}>
          全部戻す
        </button>
        <button type="button" className="kit-btn is-primary" disabled={!active || army.every((n, k) => n === 0 || isSpell(k))} onClick={finish}>
          出発
        </button>
      </div>
    </GameFrame>
  );
}

// ---- ③ 戦い ----

function BattleScreen(props: Props) {
  const { state: s, myPlayer, onAction, disabled, playerLabels } = props;
  const over = isOver(s);
  const seat = myPlayer ?? 0;
  const foe = 1 - seat;
  const me = disabled ? null : myPlayer;
  const [go, setGo] = useState(s.tick > 0);
  const count = useCountdown("battle", s.tick === 0 && !go && me !== null, () => setGo(true));
  const ready = go || s.tick > 0;
  const { state, prev, part, now } = useBattleClock(s, ready && !over && me !== null, me, (t) => onAction({ type: "tick", at: t }));
  const mine = state.sides[seat];
  const theirs = state.sides[foe];
  /** 自分の村が攻められている様子を、大きく見ているか */
  const [home, setHome] = useState(false);
  const [picked, setPicked] = useState(0);
  // 選んだ部隊がなくなったら、残っている部隊に移る
  const kind = mine.stock[picked] > 0 ? picked : mine.stock.findIndex((n) => n > 0);
  const playing = me !== null && ready && !over && mine.doneAt < 0;
  const drop = (e: PointerEvent<SVGSVGElement>) => {
    const cell = cellOf(e);
    if (!playing || home || kind < 0 || cell === null) return;
    onAction({ type: "drop", at: now(), kind, cell: isSpell(kind) ? nearestInside(cell) : nearestEdge(cell) });
  };
  /** 大きく見ている村（攻めている席 by と、村の持ち主 owner） */
  const by = home ? foe : seat;
  const owner = 1 - by;
  const mini = 1 - by;
  let hint = kind < 0 ? "部隊が戦っています" : isSpell(kind) ? "魔法を落とす場所を押そう" : "村のまわりを押して部隊を出そう";
  if (over) hint = "";
  else if (mine.doneAt >= 0) hint = `${playerLabels[foe]}の攻めを待っています`;
  else if (home) hint = "自分の村を見ています";
  const secondsLeft = Math.ceil((BATTLE_TICKS - state.tick) / TICKS_PER_SEC);
  return (
    <GameFrame {...frameOf(props, over)} actors={over ? [] : [0, 1]} hint={hint} countdown={{ count, note: "相手の村を多くこわした方の勝ち" }}>
      <div className="vl-status vl-top">
        <div className="vl-scores">
          {[foe, seat].map((p) => (
            <div key={p} className={`vl-score seat-c${p}`}>
              <span className="vl-foe-name">{playerLabels[p]}</span>
              <span className="vl-bar"><i style={{ width: `${brokenPercent(state.sides[p])}%` }} /></span>
              <b>{brokenPercent(state.sides[p])}%</b>
            </div>
          ))}
        </div>
        <div className="vl-time">
          <span>残り</span>
          <b>{clock(secondsLeft)}</b>
        </div>
        <button type="button" className={`vl-mini seat-c${1 - mini}`} aria-label={home ? "相手の村に戻る" : "自分の村を見る"} onClick={() => setHome(!home)}>
          <svg viewBox={`0 0 ${GRID * S} ${GRID * S}`} aria-hidden="true">
            <MiniView side={state.sides[mini]} seat={1 - mini} by={mini} />
          </svg>
        </button>
      </div>
      <svg viewBox={BOARD} className="vl-field" role="group" aria-label={`${playerLabels[owner]}の村`} onPointerDown={drop}>
        <Outside />
        <Land village={state.villages[owner]} seat={owner} side={home ? theirs : mine} />
        <SideView side={home ? theirs : mine} prev={prev.sides[by] ?? null} by={by} tick={state.tick} part={part} />
        {!home && playing && kind >= 0 && <DropFrame inside={isSpell(kind)} />}
        {over && (
          <text x={(GRID * S) / 2} y={(GRID * S) / 2 + 3} textAnchor="middle" className="vl-banner">
            おしまい！
          </text>
        )}
      </svg>
      <div className="vl-stock">
        {UNITS.map((u, k) => (
          <button
            key={u.name}
            type="button"
            className={"kit-btn vl-item" + (k === kind ? " is-selected" : "") + (isSpell(k) ? " is-spell" : "")}
            aria-pressed={k === kind}
            disabled={!playing || mine.stock[k] === 0}
            onClick={() => {
              setPicked(k);
              setHome(false);
            }}
          >
            <span className="vl-item-top">
              <Pic><UnitArt kind={k} /></Pic>
              <span className="vl-left">×{mine.stock[k]}</span>
            </span>
            <b>{u.name}</b>
          </button>
        ))}
      </div>
    </GameFrame>
  );
}

/** 今選んでいるものを出せる場所の枠（魔法は村の中、部隊は村のまわり） */
function DropFrame({ inside }: { inside: boolean }) {
  const p = inside ? S + 0.6 : 1.5;
  return <rect x={p} y={p} width={GRID * S - p * 2} height={GRID * S - p * 2} rx="3" fill="none" stroke={inside ? "#8a6fc4" : "#fff"} strokeWidth="0.9" strokeDasharray="2.4 1.8" pointerEvents="none" />;
}

/** 押したマス（size×size の盤のうち。外なら null） */
function cellOf(e: PointerEvent<SVGSVGElement>): number | null {
  const r = e.currentTarget.getBoundingClientRect();
  const x = Math.floor(((e.clientX - r.left) / r.width) * GRID);
  const y = Math.floor(((e.clientY - r.top) / r.height) * GRID);
  return x < 0 || y < 0 || x >= GRID || y >= GRID ? null : y * GRID + x;
}

/** 村と、そのまわりの1マス（部隊が出てくるところ。何も置けない） */
const BOARD = `0 0 ${GRID * S} ${GRID * S}`;
const Outside = () => <rect width={GRID * S} height={GRID * S} rx="3" fill="#8fc56f" />;

/** 地面と、置いてあるもの。side があれば、こわれたものはがれきにする */
function Land({ village, seat, side }: { village: Village; seat: number; side?: Side }) {
  const hidden = side ? toCells(side.hidden) : [];
  const mark = (x: number, c: number) => (hidden.includes(c) ? "2" : x !== EMPTY && side && side.land[toGrid(c)] === 0 ? "1" : "0");
  return <LandView village={village} seat={seat} gone={village.map(mark).join("")} />;
}
/** gone は、こわれたマス（1）と、まだはたらいていない罠（2）の印（同じなら描き直さない） */
const LandView = memo(function LandView({ village, seat, gone }: { village: Village; seat: number; gone: string }) {
  return (
    <g pointerEvents="none">
      <rect x={S} y={S} width={SIZE * S} height={SIZE * S} fill="#a9d68a" />
      {village.map((_, c) => ((c + Math.floor(c / SIZE)) % 2 ? <rect key={c} x={gx(toGrid(c)) - S / 2} y={gy(toGrid(c)) - S / 2} width={S} height={S} fill="#b8e09b" /> : null))}
      {village.map((item, c) =>
        item === EMPTY ? null : (
          <g key={c} transform={`translate(${gx(toGrid(c))} ${gy(toGrid(c))})`}>
            {gone[c] === "1" ? isBuilding(item) && <RubbleArt /> : <g opacity={gone[c] === "2" ? 0.55 : 1}><ItemArt kind={item} color={`var(--seat${seat})`} /></g>}
          </g>
        ),
      )}
    </g>
  );
});

/** 部隊・魔法・攻撃・建物の体力。by は攻めている席 */
function SideView({ side, prev, by, tick, part }: { side: Side; prev: Side | null; by: number; tick: number; part: number }) {
  const before = new Map(prev?.units.map((u) => [u.id, u]));
  const time = tick - 1 + part;
  const where = (u: Unit) => {
    const p = before.get(u.id) ?? u;
    return { x: at(p.x + (u.x - p.x) * part), y: at(p.y + (u.y - p.y) * part) };
  };
  return (
    <g pointerEvents="none">
      {side.spells.map((b) => (time < b.at || b.kind === LIGHTNING ? null : <SpellArea key={`${b.cell} ${b.at} ${b.kind}`} heal={b.kind === HEAL} x={gx(b.cell)} y={gy(b.cell)} />))}
      {side.units.map((u) => {
        const { x, y } = where(u);
        const flying = isFlying(u.kind);
        const hit = Math.max(0, 1 - Math.abs(time - u.hit - 1) / 1.5);
        return (
          <g key={u.id} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`}>
            <ellipse cx="0" cy="3.4" rx="2.6" ry="0.8" fill={`var(--seat${by})`} stroke="#26324f" strokeWidth="0.3" />
            <g transform={`translate(${((u.id % 3) - 1) * 0.8} ${(flying ? -2.4 : 0) - hit}) scale(${1 + hit * 0.12})`}>
              <UnitArt kind={u.kind} under={isUnder(u)} />
            </g>
            {u.hp < UNITS[u.kind].hp && <HpBar rate={u.hp / UNITS[u.kind].hp} color="#5fd06a" y={flying ? -7.2 : -5} />}
          </g>
        );
      })}
      {side.land.map((item, c) =>
        side.hp[c] > 0 && side.hp[c] < ITEMS[item].hp ? (
          <g key={c} transform={`translate(${gx(c)} ${gy(c)})`}>
            <HpBar rate={side.hp[c] / ITEMS[item].hp} color="#ff7a59" y={-5} />
          </g>
        ) : null,
      )}
      {side.guns.map((g) => {
        if (isFrozen(side, g.cell, tick)) return <path key={g.cell} transform={`translate(${gx(g.cell)} ${gy(g.cell)})`} d="M-4.4 4 V-2 L-2 -4.4 H2 L4.4 -2 V4Z" fill="#c9ecff" stroke="#fff" strokeWidth="0.7" opacity="0.75" />;
        const age = time - g.shot;
        const land = side.land[g.cell];
        if (isSweeper(land)) return age >= 0 && age < 9 ? <Wind key={g.cell} x={gx(g.cell)} y={gy(g.cell)} dir={dirOf(land)} f={age / 9} /> : null;
        return age >= 0 && age < 3 ? <Shot key={g.cell} kind={side.land[g.cell]} x1={gx(g.cell)} y1={gy(g.cell) - 2} x2={at(g.x)} y2={at(g.y)} f={age / 3} /> : null;
      })}
      {side.sprung.map((t) => {
        const f = (time - t.at) / 6;
        return f >= 0 && f < 1 ? (
          <g key={`${t.cell}`} transform={`translate(${gx(t.cell)} ${gy(t.cell)})`}>
            <circle r={(ITEMS[t.item].splash / CELL) * S * (0.4 + 0.6 * f)} fill={t.item === AIR_BOMB ? "#f5a3c0" : "#ff9d3c"} stroke="#fff" strokeWidth="1" opacity={(1 - f) * 0.8} />
            <g opacity={1 - f}><ItemArt kind={t.item} /></g>
          </g>
        ) : null;
      })}
      {side.spells.map((b) => {
        const key = `${b.cell} ${b.at} ${b.kind}`;
        const [x, y] = [gx(b.cell), gy(b.cell)];
        if (time < b.at)
          return (
            <g key={key} transform={`translate(${x} ${y - (b.at - time) * 5})`}>
              <UnitArt kind={b.kind} />
            </g>
          );
        const f = (time - b.at) / 6;
        return b.kind === LIGHTNING && f < 1 ? (
          <g key={key} transform={`translate(${x} ${y})`} opacity={1 - f}>
            <circle r={5 + f * 11} fill="#fff3b0" stroke="#ffc21a" strokeWidth="1" opacity="0.8" />
            <path d="M4 -30 L-3 -12 H2 L-2 2 L6 -15 H1 L8 -30Z" fill="#ffc21a" stroke="#26324f" strokeWidth="0.6" strokeLinejoin="round" />
          </g>
        ) : null;
      })}
    </g>
  );
}

/** 回復・氷が効いている範囲（3×3マス） */
const SpellArea = ({ heal, x, y }: { heal: boolean; x: number; y: number }) => (
  <rect x={x - S * 1.5} y={y - S * 1.5} width={S * 3} height={S * 3} rx="4" fill={heal ? "#ffd1e0" : "#bfe6fb"} stroke={heal ? "#e97fa6" : "#5aa9d6"} strokeWidth="0.8" opacity="0.6" />
);

const HpBar = ({ rate, color, y }: { rate: number; color: string; y: number }) => (
  <>
    <rect x="-3" y={y} width="6" height="1.1" rx="0.5" fill="#26324f" />
    <rect x="-2.8" y={y + 0.2} width={5.6 * rate} height="0.7" rx="0.35" fill={color} />
  </>
);

/** 施設の攻撃の見た目。f は 0（撃った）〜1（消える） */
/** 送風機の風が届く広さ（前の120度） */
function WindArea({ cell, dir }: { cell: number; dir: number }) {
  const r = (ITEMS[SWEEPER].range / CELL) * S;
  const x = r * Math.sin(Math.PI / 3);
  return <path d={`M0 0 L${-x} ${-r / 2} A${r} ${r} 0 0 1 ${x} ${-r / 2}Z`} transform={`translate(${gx(cell)} ${gy(cell)}) rotate(${dir * 90})`} fill="#7fd1f5" stroke="#3aa0e0" strokeWidth="0.5" opacity="0.35" pointerEvents="none" />;
}
/** 送風機の風（前へ広がる弧） */
function Wind({ x, y, dir, f }: { x: number; y: number; dir: number; f: number }) {
  const r = (ITEMS[SWEEPER].range / CELL) * S * (0.25 + 0.75 * f);
  return (
    <g transform={`translate(${x} ${y}) rotate(${dir * 90})`} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity={(1 - f) * 0.9}>
      {[1, 0.8, 0.6].map((k) => <path key={k} d={`M${-r * k * 0.8} ${-r * k * 0.6} A${r * k} ${r * k} 0 0 1 ${r * k * 0.8} ${-r * k * 0.6}`} />)}
    </g>
  );
}
function Shot({ kind, x1, y1, x2, y2, f }: { kind: number; x1: number; y1: number; x2: number; y2: number; f: number }) {
  const x = x1 + (x2 - x1) * f;
  const y = y1 + (y2 - y1) * f;
  // 範囲攻撃は、当たる広さのまま爆発を見せる
  if (ITEMS[kind].splash > 0) return <circle cx={x2} cy={y2} r={(ITEMS[kind].splash / CELL) * S * (0.4 + 0.6 * f)} fill={kind === MORTAR ? "#ff9d3c" : "#9b6bf0"} opacity={(1 - f) * 0.6} />;
  if (kind === CANNON) return <circle cx={x} cy={y} r="1.3" fill="#26324f" />;
  const tail = Math.max(0, f - 0.35);
  return <line x1={x1 + (x2 - x1) * tail} y1={y1 + (y2 - y1) * tail} x2={x} y2={y} stroke={kind === AIRGUN ? "#d6336c" : "#26324f"} strokeWidth={kind === AIRGUN ? 1.4 : 0.9} strokeLinecap="round" />;
}

/** 小さい村（もう1つの戦い） */
function MiniView({ side, seat, by }: { side: Side; seat: number; by: number }) {
  return (
    <>
      <rect width={GRID * S} height={GRID * S} fill="#a9d68a" />
      {side.land.map((item, c) => (item === EMPTY ? null : <rect key={c} x={gx(c) - S / 2} y={gy(c) - S / 2} width={S} height={S} fill={item === CASTLE ? `var(--seat${seat})` : item === WALL ? "#d8b98c" : "#26324f"} />))}
      {side.units.map((u) => (
        <circle key={u.id} cx={at(u.x)} cy={at(u.y)} r="4" fill={`var(--seat${by})`} stroke="#fff" strokeWidth="1.2" />
      ))}
    </>
  );
}

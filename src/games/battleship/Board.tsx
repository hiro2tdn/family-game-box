import { useEffect, useMemo, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { G, isOver, layoutSea, leftOf, randomShips, ready, shipCells, SHIPS, sunk, type ShipPlace, type ShipsAction, type ShipsState } from "./rules";
import "./style.css";

/** 押したマスに船 k を動かす（はみ出すときは海の中に寄せる） */
function moveTo(k: number, at: number, flat: boolean): ShipPlace {
  const len = SHIPS[k];
  const r = Math.min(Math.floor(at / G.cols), flat ? G.rows - 1 : G.rows - len);
  const c = Math.min(at % G.cols, flat ? G.cols - len : G.cols - 1);
  return { at: r * G.cols + c, flat };
}

/** 船 k を place に置くと、ほかの船と重なるか */
function overlaps(ships: ShipPlace[], k: number, place: ShipPlace): boolean {
  const mine = new Set(shipCells(k, place) ?? []);
  return ships.some((p, j) => j !== k && (shipCells(j, p) ?? []).some((i) => mine.has(i)));
}

/** 船を置く画面（みんなが同時に、自分の海にこっそり置く） */
function Placing({ state, myPlayer, onAction, disabled, playerLabels }: BoardProps<ShipsState, ShipsAction>) {
  const me = myPlayer ?? 0;
  const placed = !!state.seas[me];
  const [ships, setShips] = useState<ShipPlace[]>(() => randomShips(Math.random));
  const [sel, setSel] = useState(0);
  const [msg, setMsg] = useState("");
  const draft = useMemo(() => layoutSea(ships), [ships]);
  const sea = state.seas[me] ?? draft;
  const can = !disabled && !placed && myPlayer !== null;
  const tryPlace = (k: number, place: ShipPlace) => {
    if (overlaps(ships, k, place)) {
      setMsg("ほかの船と重なるので置けません");
      return;
    }
    setShips(ships.map((p, j) => (j === k ? place : p)));
    setMsg("");
  };
  const tap = (i: number) => {
    const hitShip = sea?.[i] ?? -1;
    if (hitShip >= 0 && hitShip !== sel) {
      setSel(hitShip);
      setMsg("");
      return;
    }
    tryPlace(sel, moveTo(sel, i, ships[sel].flat));
  };
  const waiting = state.seas.flatMap((x, p) => (x || p === me ? [] : [playerLabels[p]]));
  return (
    <>
      <p className="kit-msg" aria-live="polite">
        {placed ? `${waiting.join("・")}が船を置くのを待っています` : msg || "船を選んでマスを押すと、そこに動きます"}
      </p>
      <div className="kit-row bs-tools">
        {SHIPS.map((len, k) => (
          <button key={k} type="button" className={"kit-btn bs-pick" + (sel === k ? " is-selected" : "")} disabled={!can} onClick={() => setSel(k)}>
            {len}マス
          </button>
        ))}
        <button type="button" className="kit-btn" disabled={!can} onClick={() => tryPlace(sel, moveTo(sel, ships[sel].at, !ships[sel].flat))}>
          向きを変える
        </button>
        <button
          type="button"
          className="kit-btn"
          disabled={!can}
          onClick={() => {
            setShips(randomShips(Math.random));
            setMsg("");
          }}
        >
          おまかせ
        </button>
      </div>
      <p className="kit-sub">{playerLabels[me]}の海（相手には見えません）</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="(100cqh - 180px)"
        className="bs-sea"
        cell={(i) => {
          const k = sea?.[i] ?? -1;
          return { can, className: k >= 0 ? "bs-ship" + (can && k === sel ? " is-picked" : "") : "" };
        }}
        onCell={tap}
      />
      <button type="button" className="kit-btn is-primary bs-done" disabled={!can || !draft} onClick={() => onAction({ type: "place", ships })}>
        {placed ? "置きました" : "これで決定"}
      </button>
    </>
  );
}

/**
 * うつ画面の、相手の海（大）と自分の海（小）の高さ：文字などを除いた残りをほぼ 3:1 に分ける。
 * 3人以上では、上に相手を選ぶボタンの段が入る。背の低い画面では小さくなりすぎないようにする
 */
const BIG_FIT = "max(46cqh, (100cqh - 116px) * 0.74)";
const BIG_FIT_PICK = "max(46cqh, (100cqh - 176px) * 0.74)";
const SMALL_FIT = "17cqh";

export function Board(props: BoardProps<ShipsState, ShipsAction>) {
  const { state, myPlayer, onAction, onResign, disabled, playerLabels } = props;
  const placing = !ready(state);
  const { over, myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(state) || placing ? -1 : state.turn);
  const others = Array.from({ length: state.players }, (_, p) => p).filter((p) => p !== myPlayer && leftOf(state, p) > 0);
  const [target, setTarget] = useState<number>(others[0] ?? -1);
  useEffect(() => {
    if (!others.includes(target)) setTarget(others[0] ?? -1);
  }, [others, target]);
  const last = state.last;
  const sea = (p: number, show: boolean, can: boolean, small?: boolean) => (
    <GridBoard
      cols={G.cols}
      rows={G.rows}
      fit={small ? SMALL_FIT : state.players > 2 ? BIG_FIT_PICK : BIG_FIT}
      className={"bs-sea" + (small ? " is-small" : "")}
      cell={(i) => {
        const shot = state.shots[p][i];
        const ship = state.seas[p]?.[i] ?? -1;
        const hit = shot >= 0 && ship >= 0;
        return {
          can: can && shot < 0,
          className: (hit ? (sunk(state, p, ship) ? "bs-sunk" : "bs-hit") : shot >= 0 ? "bs-miss" : show && ship >= 0 ? "bs-ship" : "") + (last?.target === p && last.at === i ? " is-last" : ""),
          content: hit ? "✕" : shot >= 0 ? "・" : null,
        };
      }}
      onCell={(at) => onAction({ type: "shoot", target: p, at })}
    />
  );
  if (placing) {
    return (
      <GameFrame
        className="battleship"
        {...frame}
        canResign={false}
        actors={state.seas.flatMap((x, p) => (x ? [] : [p]))}
        notes={state.seas.map((x) => (x ? "置いた" : "置いている"))}
        hint="船を置いて「これで決定」"
      >
        <Placing {...props} />
      </GameFrame>
    );
  }
  return (
    <GameFrame
      className="battleship"
      {...frame}
      scores={Array.from({ length: state.players }, (_, p) => leftOf(state, p))}
      unit="マス"
      hint="うつ相手とマスを選んでね"
    >
      <p className="kit-msg" aria-live="polite">
        {last ? `${playerLabels[last.seat]}が ${playerLabels[last.target]}の海をうった → ${last.sunk ? "しずめた！" : last.hit ? "当たり！" : "はずれ"}` : "当たったらもう1回うてるよ"}
      </p>
      {others.length > 1 && (
        <div className="kit-row">
          {others.map((p) => (
            <button key={p} type="button" className={`kit-btn seat-c${p}` + (target === p ? " is-selected" : "")} onClick={() => setTarget(p)}>
              {playerLabels[p]}の海
            </button>
          ))}
        </div>
      )}
      {target >= 0 && (
        <>
          <p className="kit-sub">{playerLabels[target]}の海（残り {leftOf(state, target)}マス）</p>
          {sea(target, over, myTurn)}
        </>
      )}
      {myPlayer !== null && (
        <>
          <p className="kit-sub">{playerLabels[myPlayer]}の海</p>
          {sea(myPlayer, true, false, true)}
        </>
      )}
    </GameFrame>
  );
}

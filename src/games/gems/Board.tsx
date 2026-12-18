import { roundsOver, type RoundsAction } from "../../platform/kit/rounds";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { gemsLeft, rules, SIZE, type GemsState } from "./rules";
import "./style.css";

const GEM_COLOR = ["", "#46b4d8", "#3a9a5c", "#d4463c"];

/** 宝石の絵（オリジナル。点の数で色が変わる） */
function Gem({ value }: { value: number }) {
  return (
    <svg viewBox="0 0 20 20" className="gm-gem" aria-hidden>
      <polygon points="10,2 17,8 10,18 3,8" fill={GEM_COLOR[value]} stroke="#26324f" strokeWidth="1.2" strokeLinejoin="round" />
      <polygon points="10,2 13,8 10,18 7,8" fill="#fff" opacity="0.35" />
      <line x1="3" y1="8" x2="17" y2="8" stroke="#26324f" strokeWidth="0.8" />
      <text x="10" y="13.5" textAnchor="middle" fontSize="6" fontWeight="700" fill="#fff">{value}</text>
    </svg>
  );
}

export function Board({ state, myPlayer, onAction, disabled, playerLabels, onResign, held = [] }: BoardProps<GemsState, RoundsAction>) {
  const over = roundsOver(rules.spec, state);
  // 選んだ席（ほかの人は、サーバーが預かっている席。どこへ動くかは、みんなが選ぶまで見えない）
  const picked = state.picks.map((x, i) => x !== null || held.includes(i));
  const actors = over ? [] : picked.flatMap((p, i) => (p ? [] : [i]));
  const mine = myPlayer !== null ? state.picks[myPlayer] : null;
  const canPick = !disabled && !over && myPlayer !== null && mine === null;
  const can = new Set(canPick ? rules.spec.choices(state, myPlayer!).map(Number) : []);
  const last = state.history[state.history.length - 1];
  return (
    <GameFrame
      className="gems"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      scores={state.scores}
      unit="点"
      notes={picked.map((p) => (p && !over ? "選んだ" : undefined))}
      hint={mine !== null && !over ? "みんなを待っています…" : "光っているマスをタップ"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {over ? "終わり" : `${state.round + 1} / ${state.rounds} 回目`}　残りの宝石 {gemsLeft(state)}個
      </p>
      <p className="kit-msg">{last?.note || "みんな同時に動きます"}</p>
      <GridBoard
        cols={SIZE}
        rows={SIZE}
        fit="70cqh"
        className="gm-board"
        cell={(i) => {
          const g = state.extra.gems[i];
          const here = state.extra.pos.map((p, k) => (p === i ? k : -1)).filter((k) => k >= 0);
          const chosen = mine !== null && Number(mine) === i;
          return {
            can: can.has(i),
            className: chosen ? "gm-chosen" : "",
            label: g > 0 ? `宝石 ${g}点` : undefined,
            content: (
              <>
                {g > 0 && <Gem value={g} />}
                {here.length > 0 && (
                  <span className="gm-pieces">
                    {here.map((k) => (
                      <span key={k} className={`gm-piece seat-c${k}` + (k === myPlayer ? " is-me" : "")} />
                    ))}
                  </span>
                )}
              </>
            ),
          };
        }}
        onCell={(at) => onAction({ type: "pick", value: at })}
      />
    </GameFrame>
  );
}

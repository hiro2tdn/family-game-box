import type { ReactNode } from "react";
import { roundsOver, type Pick, type RoundsAction, type RoundsSpec, type RoundsState, roundsRules } from "../kit/rounds";
import { defineGame, type BoardProps } from "../types";
import { GameFrame } from "./GameFrame";
import { seatsMeLast } from "./PlayerPanel";

export interface RoundsView<X> {
  /** 選ぶものの見せ方（ボタンの中身・結果の表） */
  label(p: Pick, s: RoundsState<X>): ReactNode;
  /** 選ぶボタンの中身（任意。省略は label と同じ。手札の枚数を付けるゲームなど） */
  choice?(p: Pick, s: RoundsState<X>, myPlayer: number): ReactNode;
  /** 前のラウンドの結果を横1列に小さく並べる（任意。場や手札に場所がいるゲーム用） */
  lastInRow?: boolean;
  /** ボタンを何列に並べるか（省略は3） */
  columns?: number;
  /** 上に出す今の回の見出し（任意。省略は「ラウンド 1 / 15」。ゲームが自分の数え方で出すとき） */
  roundLabel?(s: RoundsState<X>): string;
  /** ゲームごとの状態の見せ方（場の数・手札など。任意） */
  extra?(s: RoundsState<X>, myPlayer: number | null, labels: string[]): ReactNode;
  /** 自分の欄に出す案内（任意） */
  hint?(s: RoundsState<X>, myPlayer: number): string;
  /** 席ごとのメモ（任意）。picked[席] はその席がもう選んだか（ほかの人の選んだものは、みんなが選ぶまで届かないので、picks ではなくこれを見る） */
  notes?(s: RoundsState<X>, picked: boolean[]): (string | undefined)[];
}

/**
 * 「みんなで同時に選ぶ」型の共通の画面：
 * 上に前のラウンドの結果（だれが何を選んで何点か）、真ん中にゲームの状態、下に選ぶボタン
 */
export function makeRoundsBoard<X>(spec: RoundsSpec<X>, view: RoundsView<X>) {
  return function RoundsBoard({ state, myPlayer, onAction, disabled, playerLabels, onResign, held = [] }: BoardProps<RoundsState<X>, RoundsAction>) {
    const over = roundsOver(spec, state);
    // 選んだ席：選んだものが届いている席（自分）と、サーバーが預かっている席（ほかの人。何を選んだかはまだ見えない）
    const picked = state.picks.map((x, i) => x !== null || held.includes(i));
    const actors = over ? [] : picked.flatMap((p, i) => (p ? [] : [i]));
    const mine = myPlayer !== null ? state.picks[myPlayer] : null;
    const canPick = !disabled && !over && myPlayer !== null && mine === null;
    const last = state.history[state.history.length - 1];
    const choices = myPlayer !== null && !over ? spec.choices(state, myPlayer) : [];
    const notes = view.notes?.(state, picked) ?? picked.map((p) => (p && !over ? "選んだ" : undefined));
    return (
      <GameFrame
        className={`rounds rd-${spec.id}`}
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={-1}
        actors={actors}
        scores={state.scores}
        unit={spec.unit}
        notes={notes}
        hint={myPlayer !== null ? (mine !== null && !over ? "みんなを待っています" : (view.hint?.(state, myPlayer) ?? "1つ選んでね")) : ""}
        canResign={!disabled && !over}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      >
        <p className="kit-sub">
          {over ? "終わり" : (view.roundLabel?.(state) ?? `ラウンド ${state.round + 1} / ${state.rounds}`)}
        </p>
        {last && (
          <div className={"kit-panel rd-last" + (view.lastInRow ? " is-row" : "")} aria-live="polite" aria-label="前のラウンド">
            {!view.lastInRow && <p className="kit-sub">前のラウンド</p>}
            <ul className="rd-picks">
              {seatsMeLast(last.picks.length, myPlayer).map((i) => (
                <li key={i} className={`seat-c${i}`}>
                  <span className="seat-dot" aria-hidden />
                  <span className="rd-name">{playerLabels[i]}</span>
                  <span className="rd-pick">{view.label(last.picks[i], state)}</span>
                  <span className="rd-pts">{last.points[i] > 0 ? `+${last.points[i]}` : last.points[i] < 0 ? last.points[i] : ""}</span>
                </li>
              ))}
            </ul>
            <p className="kit-msg">{last.note}</p>
          </div>
        )}
        {view.extra?.(state, myPlayer, playerLabels)}
        {!over && myPlayer !== null && (
          // 選んだあとも、ボタンはそのまま残して選んだものを光らせる（消すと画面全体がずれる）
          <div className={"rd-choices" + (mine !== null ? " is-picked" : "")} style={{ gridTemplateColumns: `repeat(${view.columns ?? 3}, minmax(0, 1fr))` }}>
            {choices.map((c) => (
              <button
                key={c}
                type="button"
                className={"kit-btn" + (mine === c ? " is-selected" : "")}
                aria-pressed={mine === c}
                disabled={!canPick}
                onClick={() => onAction({ type: "pick", value: c })}
              >
                {(view.choice ?? view.label)(c, state, myPlayer)}
              </button>
            ))}
          </div>
        )}
      </GameFrame>
    );
  };
}

/** 同時に選ぶゲームのモジュール（rules.ts の roundsRules と見せ方を合わせる） */
export function roundsGame<X>(rules: ReturnType<typeof roundsRules<X>>, view: RoundsView<X>) {
  return defineGame({ ...rules, Board: makeRoundsBoard(rules.spec, view) });
}

import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { PlayingCard } from "../../platform/ui/PlayingCard";
import { card, scoreOf, shownScore, SLOTS, type GolfAction, type GolfState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<GolfState, GolfAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, state.over ? -1 : state.turn);
  const drawn = state.drawn;
  const top = state.discard[state.discard.length - 1];
  const shown = state.grids.map((g, i) => (state.over ? scoreOf(g) : shownScore(g, state.up[i])));
  const hidden = myPlayer !== null ? state.up[myPlayer].some((x) => !x) : false;
  const Grid = ({ seat, small }: { seat: number; small?: boolean }) => (
    <div className={"gf-grid" + (small ? " is-small" : "")}>
      {Array.from({ length: SLOTS }, (_, k) => {
        const id = state.grids[seat][k];
        const up = state.up[seat][k];
        const mine = seat === myPlayer && myTurn && !!drawn;
        return (
          <PlayingCard
            key={k}
            small={small}
            card={up ? card(id) : null}
            can={mine}
            onClick={
              seat === myPlayer
                ? () => {
                    if (!mine) return;
                    onAction({ type: "swap", pos: k });
                  }
                : undefined
            }
            label={mine ? `${k + 1}番目と入れかえる` : undefined}
          />
        );
      })}
    </div>
  );
  return (
    <GameFrame
      className="cardgolf"
      {...frame}
      scores={shown}
      unit="点"
      notes={state.closer >= 0 ? state.grids.map((_g, i) => (i === state.closer ? "全部表に！" : undefined)) : undefined}
      hint={drawn ? "入れかえるカードをタップ" : "山かすて札から引いてね"}
    >
      <div className="gf-others">
        {Array.from({ length: state.players }, (_, p) => p)
          .filter((p) => p !== myPlayer)
          .map((p) => (
            <div key={p} className={`gf-other seat-c${p}`}>
              <span><span className="seat-dot" aria-hidden />{playerLabels[p]}</span>
              <Grid seat={p} small />
            </div>
          ))}
      </div>
      <div className="kit-table-area">
        <p className="kit-sub">{state.last ? `${playerLabels[state.last.seat]}：${state.last.text}` : "点は少ないほどよい・11と12は10点・13は0点"}</p>
        <div className="kit-row">
          <PlayingCard card={null} can={myTurn && !drawn} onClick={() => onAction({ type: "draw", from: "pile" })} label={`山から引く（残り${state.pile.length}枚）`} />
          {top !== undefined ? (
            <PlayingCard card={card(top)} can={myTurn && !drawn} onClick={() => onAction({ type: "draw", from: "discard" })} label={`捨て札の${card(top).rank}を引く`} />
          ) : (
            <span className="pcard" />
          )}
          {/* 引いたカードの場所は、引く前から取っておく（場の大きさを変えない） */}
          <div className="gf-drawn" style={drawn ? undefined : { visibility: "hidden" }} aria-hidden={!drawn}>
            <span className="kit-sub">引いた</span>
            <PlayingCard card={drawn ? card(drawn.id) : null} picked />
          </div>
        </div>
      </div>
      {myTurn && drawn?.from === "pile" && (
        <div className="kit-row">
          {hidden ? (
            <span className="kit-sub">いらないなら：</span>
          ) : null}
          {hidden ? (
            myPlayer !== null &&
            state.up[myPlayer].map((u, k) =>
              u ? null : (
                <button key={k} type="button" className="kit-btn" onClick={() => onAction({ type: "toss", flip: k })}>
                  捨てて{k + 1}番を表に
                </button>
              ),
            )
          ) : (
            <button type="button" className="kit-btn" onClick={() => onAction({ type: "toss", flip: -1 })}>
              捨てる
            </button>
          )}
        </div>
      )}
      {myPlayer !== null && <Grid seat={myPlayer} />}
    </GameFrame>
  );
}

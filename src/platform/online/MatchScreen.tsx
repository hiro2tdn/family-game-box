/**
 * 部屋の画面（OnlinePlay.tsx）のゲーム中：ゲームの盤、結果（「もう一度」）、ゲーム終了、遊び方、つなぎ直しのお知らせ。
 * 通信や部屋の決まりは OnlinePlay が受け持ち、ここは画面と、押したときに OnlinePlay へ伝えることだけ
 */
import type { ReactNode } from "react";
import type { Look } from "../../shared/avatar";
import type { MemberId } from "../../shared/room-protocol";
import type { LiveChannel } from "../live";
import { LiveContext } from "../live";
import type { AnyGameModule, GameResult } from "../types";
import "../ui/landscape.css";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { GameGuide } from "../ui/GameGuide";
import { ResultSlotContext } from "../ui/resultSlot";
import { CpuAvatar } from "../ui/Avatar";
import { SeatLooksContext, type SeatLook } from "../ui/SeatFace";
import { SeatNamesContext } from "../ui/seatNames";
import { MemberStates } from "./GameSelect";
import type { useResultTiming } from "./hooks";
import { seatColorStyle } from "./parts";
import { ResultPanel, ResultTitle } from "./ResultPanel";
import { cpuSeatsOf, fitsPlayers, type MatchView } from "./sync";

export function MatchScreen(p: {
  game: AnyGameModule;
  /** 今のゲーム（自分の見え方。盤には match.state を渡す） */
  match: MatchView;
  result: GameResult | null;
  /** 自分の席 */
  seat: number;
  /** 席の呼び名（遊ぶ席の数だけ。CPU の席も「青」などの名前だけで、「（CPU）」は付けない。名前で分かる） */
  labels: string[];
  me: MemberId;
  nameOf: (m: MemberId) => string;
  colorOf: (m: MemberId) => number;
  lookOf: (m: MemberId) => Look | null;
  /** 今部屋でつながっている人（自分を含む） */
  roster: MemberId[];
  /** このゲームに参加している人 */
  players: MemberId[];
  online: boolean;
  /** だれかが部屋を出た・接続が戻らなかったので、ゲームを終わりにした */
  ended: boolean;
  /** ゲームをやめられるとき（自分が参加していて、まだ勝負がついていない）。下のメニューの右に「やり直す」を出す */
  canQuit: boolean;
  /** ゲームの途中で部屋を出た人 */
  goneInMatch: MemberId | undefined;
  /** つながっていない人を待っている */
  lost: boolean;
  missing: MemberId[];
  remainMs: number;
  reconnecting: string | null;
  message: { text: string; info?: boolean } | null;
  /** 「もう一度」を押した人（id のゲームのあと） */
  votes: { id: number; members: MemberId[] };
  /** 自分が「もう一度」を押した */
  onAgain: () => void;
  /** 自分の席の操作をサーバーに送る */
  onAction: (action: unknown) => void;
  /** 降参をサーバーに送る */
  onResign: () => void;
  resultTiming: ReturnType<typeof useResultTiming>;
  liveChannel: LiveChannel;
  guideOpen: boolean;
  onCloseGuide: () => void;
  /** 「やり直す」を押した（確かめる） */
  onAskRestart: () => void;
  onBackToSelect: () => void;
  canGoBack: boolean;
  menuBar: (forward?: ReactNode) => ReactNode;
  stampPicker: (when: "start" | "end") => ReactNode;
  stampBadge: (m: MemberId) => ReactNode;
}) {
  const { game, match, result, seat, labels, me, nameOf, roster, players, online, ended, goneInMatch, votes, resultTiming } = p;
  // ゲームの画面では、自分の席は自分の名前で呼ぶ（「黒」「いぬ」など席の呼び名のゲームでも、自分だけは名前）
  const boardLabels = labels.map((l, i) => (i === seat && !game.usesNames ? nameOf(me) : l));
  const Board = game.Board;
  /** 席ごとの顔（人の席はその人の見た目、CPU の席はロボット） */
  const cpuSeats = cpuSeatsOf(match, match.players);
  const seatLooks: SeatLook[] = labels.map((_, s) => {
    const m = match.seats.indexOf(s);
    return cpuSeats.includes(s) ? "cpu" : m >= 0 ? p.lookOf(m) : null;
  });

  /** 再戦：同じゲーム・同じ設定で、今部屋にいる人ともう一度始める。ゲームに参加したみんなが「もう一度」を押したら、部屋のサーバーが始める */
  const canRematch = online && fitsPlayers(game, roster.length);
  const iWantAgain = votes.id === match.id && votes.members.includes(me);
  const rematch = () => {
    if (!canRematch || iWantAgain) return;
    p.onAgain();
  };
  /** 「もう一度」を待つ人（参加していて、今部屋にいる人） */
  const againPlayers = players.filter((m) => roster.includes(m));
  /** CPU の席。結果の欄では、はじめから「もう一度！」の人として並べる（スタンプは押さない） */
  const againCpus = cpuSeats;
  const againTotal = againPlayers.length + againCpus.length;
  const againCount =
    againPlayers.filter((m) => votes.id === match.id && votes.members.includes(m)).length + againCpus.length;
  /** 「もう一度」のボタンの文字。押す前と後の文字を重ねて置き、広い方の幅にそろえる（押してもボタンの大きさが変わらず、周りがずれない） */
  const againLabel = (
    <span className="again-label">
      <span className={iWantAgain ? "is-off" : ""}>もう一度</span>
      <span className={iWantAgain ? "" : "is-off"}>{`待っています ${againCount}/${againTotal}`}</span>
    </span>
  );
  const voted = (m: MemberId) => votes.id === match.id && votes.members.includes(m);
  /** ゲームの途中の「やり直す」（同じゲームを最初から。押すと確かめる） */
  const restartButton = (
    <button type="button" className="btn btn-quiet menu-forward menu-again" onClick={p.onAskRestart} disabled={!canRematch}>
      やり直す
    </button>
  );
  /** 「もう一度」は、ゲーム選択の「次へ」「始める」と同じく、下のメニューの右（左の「‹ 準備に戻る」と並べて、続けるかやめるかを選ぶ） */
  const againButton = (
    <button type="button" className="btn btn-primary menu-forward menu-again" onClick={rematch} disabled={!canRematch || iWantAgain}>
      {againLabel}
    </button>
  );
  /**
   * 結果（勝ち負け・もう一度したい人・スタンプ）。盤の下の遊ぶ人の欄の位置から上に重ねて出す。
   * 閉じると欄と同じ高さの1行（見出しだけ）になって、盤が全部見える。「もう一度」は下のメニューの右
   */
  const resultPanel =
    result && !ended && resultTiming.ready ? (
      <ResultPanel
        result={result}
        title={<ResultTitle result={result} seat={seat} labels={boardLabels} twoSeats={match.players === 2} solo={match.players === 1} />}
        open={resultTiming.open}
        onOpen={resultTiming.setOpen}
        again={
          againTotal > 1 && (
            <>
              <MemberStates
                label="もう一度したい人"
                members={againPlayers}
                yes={voted}
                yesText="もう一度！"
                nameOf={nameOf}
                colorOf={p.colorOf}
                lookOf={p.lookOf}
                badge={p.stampBadge}
                extra={againCpus.map((seat) => (
                  <li key={`cpu${seat}`} className="is-yes">
                    <span className="member-face is-small" aria-hidden>
                      <CpuAvatar color={`var(--seat${seat})`} />
                    </span>
                    <span className="again-name">{labels[seat]}</span>
                    <span className="again-state">もう一度！</span>
                  </li>
                ))}
              />
              <p className="again-note">みんなが「もう一度」を押すと始まります</p>
              {p.stampPicker("end")}
            </>
          )
        }
      />
    ) : null;

  return (
    <section className={"play" + (game.landscape ? " is-landscape" : "")}>
      <div className="play-board" style={seatColorStyle(match.colors)}>
        <SeatNamesContext.Provider value={boardLabels}>
        <SeatLooksContext.Provider value={seatLooks}>
        <ResultSlotContext.Provider value={{ node: resultPanel, register: resultTiming.registerSlot }}>
        <LiveContext.Provider value={p.liveChannel}>
        <ErrorBoundary key={match.id /* 新しいゲーム（「もう一度」も）では画面を作り直し、ゲームの画面が持つ途中の状態を残さない */}>
        <Board
          state={match.state}
          myPlayer={seat}
          onAction={p.onAction}
          onResign={(player) => {
            if (player === seat) p.onResign();
          }}
          disabled={!!result || !online || ended}
          playerLabels={boardLabels}
          onBusyChange={resultTiming.setBoardBusy}
          held={match.held}
        />
        </ErrorBoundary>
        </LiveContext.Provider>
        </ResultSlotContext.Provider>
        </SeatLooksContext.Provider>
        </SeatNamesContext.Provider>

        {resultPanel && resultTiming.slots === 0 && <div className="result-dock result-fallback">{resultPanel}</div>}

        {ended && (
          <div className="result" role="dialog" aria-label="ゲーム終了">
            <p className="result-title">ゲーム終了</p>
            <p className="result-reason">
              {goneInMatch !== undefined
                ? `${nameOf(goneInMatch)}が部屋を出ました`
                : "接続が戻らなかったため、ゲームを終わりにしました"}
            </p>
            <div className="button-row">
              <button className="btn btn-primary" onClick={p.onBackToSelect} disabled={!p.canGoBack}>準備に戻る</button>
            </div>
          </div>
        )}

        {p.guideOpen && (
          <div className="result guide-sheet" role="dialog" aria-label="遊び方">
            <GameGuide key={game.id} game={game} open />
            <div className="button-row">
              <button className="btn btn-primary" onClick={p.onCloseGuide}>閉じる</button>
            </div>
          </div>
        )}

        {p.lost && !ended && (
          <div className="toast toast-info" role="status">
            <p>
              {!online && p.reconnecting ? p.reconnecting : `${p.missing.map(nameOf).join("・")}の再接続を待っています…`}
            </p>
            <p className="toast-sub">あと {Math.max(0, Math.ceil(p.remainMs / 1000))} 秒</p>
          </div>
        )}

        {p.message && (
          <div className={p.message.info ? "toast toast-info" : "toast"} role={p.message.info ? "status" : "alert"}>
            <p>{p.message.text}</p>
          </div>
        )}
      </div>
      {p.menuBar(resultPanel ? againButton : p.canQuit ? restartButton : undefined)}
    </section>
  );
}

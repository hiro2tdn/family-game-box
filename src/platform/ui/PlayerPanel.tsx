import type { ReactNode } from "react";
import { Marquee } from "./Marquee";
import { ResignButton } from "./ResignButton";
import { useHasResult, useResultSlot } from "./resultSlot";
import { SeatFace } from "./SeatFace";
import { useSeatNames } from "./seatNames";

/**
 * 3人以上でも使える「遊ぶ人の欄」：
 * - 盤の上（相手の側）：ほかの人の札（PlayerChips）を人数分、横1列に。名前・点数・メモ。番の人の札は席の色でぬる
 * - 盤の下（自分の側）：自分の欄（PlayerInfo / MyBar）。番の案内（自分の番は大きく「（自分の名前）の番」）・自分の点数・降参。
 *   ゲームが終わると、ここから結果が出る
 * 席の色は共通の seat-c0〜seat-c5（styles.css）。ゲームの絵でも同じ色を使うと、だれのものか分かりやすい
 */
export interface PlayerPanelProps {
  /** 席ごとの呼び名（基盤から渡される playerLabels） */
  labels: string[];
  /** 自分の席（基盤から渡される myPlayer） */
  myPlayer: number | null;
  /** 今の番の席（番がないとき・勝負がついたあとは -1） */
  turn: number;
  /** 席ごとの点数（任意） */
  scores?: (number | string)[];
  /** 点数の単位（任意。例：「こ」） */
  unit?: string;
  /**
   * 今操作できる席（任意。みんなが同時に選ぶゲーム用。turn より優先）。
   * ほかの人の札は「考え中」、自分が入っていれば自分の欄は「（自分の名前）の番」になる
   */
  actors?: number[];
  /** 席ごとの小さなメモ（任意。札の下の段と自分の欄に出す。例：「手札 5枚」「選んだ」） */
  notes?: (string | undefined)[];
  /** 自分の欄に出す案内（任意。例：「線を1本引けます」） */
  hint?: ReactNode;
  /**
   * 番の案内の代わりに出す文（任意。番のないゲーム用。例：「1/3周 12.3秒」）。
   * あれば欄の大きな字はこれになり、hint はいつもその下に出る
   */
  status?: ReactNode;
  /** 降参ボタンを出すか（勝負がついたあと・操作できない間は false。一人で遊ぶときは、相手がいないので出さない） */
  canResign: boolean;
  onResign: () => void;
}

/** 自分の次の席から順に（自分は除く） */
export function othersInTurnOrder(count: number, me: number | null): number[] {
  const start = me ?? -1;
  return Array.from({ length: count }, (_, i) => (start + 1 + i + count) % count).filter((s) => s !== me);
}

/** 人ごとの列を縦に並べる順：ほかの人（自分の次の人から番の順）が上、自分がいつも一番下（自分の手札の側） */
export function seatsMeLast(count: number, me: number | null): number[] {
  return me === null ? othersInTurnOrder(count, null) : [...othersInTurnOrder(count, me), me];
}

/**
 * ほかの人の札（盤の上に、人数分を横1列に並べる。自分の次の人から番の順）。名前・点数・メモ。
 * 番の人の札は席の色でぬって「今の番」の札を付け、ほかの札は薄くする。ゲームが終わったら、だれの番でもない
 */
export function PlayerChips({ labels, myPlayer, turn, scores, unit, actors, notes }: Omit<PlayerPanelProps, "hint" | "status" | "canResign" | "onResign">) {
  const names = useSeatNames(labels);
  const over = useHasResult();
  const active = (s: number) => !over && (actors ? actors.includes(s) : turn === s);
  const tag = actors ? "考え中" : "今の番";
  const others = othersInTurnOrder(labels.length, myPlayer);
  // 札が狭いとき（ほかの人が2人以上）は、点数の右にメモが入らないので、メモの段を下に分ける（メモがないときも場所をとっておく）
  const noteRow = !!scores && !!notes && others.length > 1;
  return (
    <ul className={"player-chips" + (noteRow ? " has-note-row" : "")} aria-label="ほかの人">
      {others.map((s) => (
        <li key={s} className={`player-chip seat-c${s}` + (active(s) ? " is-turn" : "")}>
          <span className="player-chip-head">
            <SeatFace seat={s} />
            <span className="player-chip-name">{names[s]}</span>
          </span>
          {/* 札の上に重ねる小さな札（名前が長くて切れても見えるように、名前とは別に置く） */}
          {active(s) && <span className="player-chip-turn">{tag}</span>}
          {(scores || notes) && (
            <span className="player-chip-body">
              {scores && (
                <span className="player-chip-score">
                  {scores[s]}
                  {unit && <small>{unit}</small>}
                </span>
              )}
              {!noteRow && notes?.[s] && <Marquee className="player-chip-note">{notes[s]}</Marquee>}
            </span>
          )}
          {noteRow && <Marquee className="player-chip-note">{notes[s] ?? ""}</Marquee>}
        </li>
      ))}
    </ul>
  );
}

/** 自分の欄（盤の下）：番の案内（自分の番なら大きく「（自分の名前）の番」と操作の案内）・自分のメモ・自分の点数・降参 */
export function MyBar({ labels, myPlayer, turn, scores, unit, actors, notes, hint, status, canResign, onResign }: PlayerPanelProps) {
  const names = useSeatNames(labels);
  if (myPlayer === null) return null;
  const note = notes?.[myPlayer] && <em className="my-bar-note">{notes[myPlayer]}</em>;
  const score = scores && (
    <span className="my-bar-score" aria-label={`${names[myPlayer]}の点 ${scores[myPlayer]}`}>
      {scores[myPlayer]}
      {unit && <small>{unit}</small>}
    </span>
  );
  if (status !== undefined) {
    return (
      <div className={`my-bar seat-c${myPlayer}`}>
        <SeatFace seat={myPlayer} />
        <span className="my-bar-label" aria-live="polite">
          <strong>{status}</strong>
          <Marquee className="my-bar-sub">
            {hint}
            {note}
          </Marquee>
        </span>
        {score}
        {canResign && labels.length > 1 && <ResignButton onResign={onResign} />}
      </div>
    );
  }
  const myTurn = actors ? actors.includes(myPlayer) : turn === myPlayer;
  // 待っている間は、だれの番かをその人の色の丸つきで出す
  const waiting = actors ? (
    actors.length > 0 ? "ほかの人を待っています" : ""
  ) : turn >= 0 ? (
    <b className={`my-bar-waiting seat-c${turn}`}>
      <span className="seat-dot" aria-hidden />
      {names[turn]}の番です
    </b>
  ) : (
    ""
  );
  return (
    <div className={`my-bar seat-c${myPlayer}` + (myTurn ? " is-turn" : "")}>
      <SeatFace seat={myPlayer} />
      <span className="my-bar-label" aria-live="polite">
        {/* key：自分の番になるたびに付け直して、「（自分の名前）の番」がぽんと出る動きをやり直す */}
        <strong key={myTurn ? "turn" : "wait"}>{myTurn ? `${names[myPlayer]}の番` : waiting}</strong>
        <Marquee className="my-bar-sub">
          {myTurn && hint}
          {note}
        </Marquee>
      </span>
      {score}
      {canResign && labels.length > 1 && <ResignButton onResign={onResign} />}
    </div>
  );
}

/**
 * 盤の下の自分の欄（MyBar）。高さはいつも同じ（盤の大きさを状況で変えない）。
 * ゲームが終わると、結果がこの欄の位置から上に重なって出る。ほかの人の札（PlayerChips）は盤の上に別に置く
 */
export function PlayerInfo(props: PlayerPanelProps) {
  const result = useResultSlot();
  return (
    <div className="player-info">
      <div className="player-info-bar">
        {/* 結果が出ている間も、自分の欄は見えないまま場所を取って、高さを変えない */}
        <div className={result ? "is-hidden" : undefined} aria-hidden={result ? true : undefined}>
          <MyBar {...props} />
        </div>
        {result && <div className="result-dock">{result}</div>}
      </div>
    </div>
  );
}

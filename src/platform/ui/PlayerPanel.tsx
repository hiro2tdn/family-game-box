import type { ReactNode } from "react";
import { ResignButton } from "./ResignButton";
import { useResultSlot } from "./resultSlot";
import { useSeatNames } from "./seatNames";

/**
 * 3人以上でも使える「遊ぶ人の欄」（PlayerInfo）。盤の下にまとめて出す：
 * - 札の列：みんなの小さな札（自分が先頭、そのあと自分の次の人から番の順）。名前・点数・メモ。
 *   番の人の札は、席の色でぬって「今の番」の札を付け、ほかの札は薄くする
 * - その下：番の案内（「あなたの番」と操作の案内、または「〇〇の番です」）と降参ボタン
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
   * ほかの人の札は「考え中」、自分が入っていれば自分の欄は「あなたの番」になる
   */
  actors?: number[];
  /** 席ごとの小さなメモ（任意。札の下の段と自分の欄に出す。例：「手札 5枚」「選んだ」） */
  notes?: (string | undefined)[];
  /** 自分の欄に出す案内（任意。例：「線を1本引けます」） */
  hint?: ReactNode;
  /**
   * 番の案内の代わりに出す文（任意。番のないゲーム用。例：ころころレースの「1/3周 12.3秒」）。
   * あれば欄の大きな字はこれになり、hint はいつもその下に出る
   */
  status?: ReactNode;
  /** 降参ボタンを出すか（勝負がついたあと・操作できない間は false） */
  canResign: boolean;
  onResign: () => void;
}

/** 自分の次の席から順に（自分は除く） */
export function othersInTurnOrder(count: number, me: number | null): number[] {
  const start = me ?? -1;
  return Array.from({ length: count }, (_, i) => (start + 1 + i + count) % count).filter((s) => s !== me);
}

/** みんなの札：自分が先頭、そのあと自分の次の席から番の順。名前で出す */
export function PlayerChips({ labels, myPlayer, turn, scores, unit, actors, notes }: Omit<PlayerPanelProps, "hint" | "status" | "canResign" | "onResign">) {
  const names = useSeatNames(labels);
  const active = (s: number) => (actors ? actors.includes(s) : turn === s);
  const tag = actors ? "考え中" : "今の番";
  const order = myPlayer === null ? othersInTurnOrder(labels.length, null) : [myPlayer, ...othersInTurnOrder(labels.length, myPlayer)];
  return (
    <ul className={"player-chips" + (notes ? " has-notes" : "")} aria-label="遊ぶ人">
      {order.map((s) => (
        <li key={s} className={`player-chip seat-c${s}` + (active(s) ? " is-turn" : "") + (s === myPlayer ? " is-me" : "")}>
          <span className="seat-dot" aria-hidden />
          <span className="player-chip-name">{names[s]}</span>
          {/* 札の上に重ねる小さな札（呼び名が長くて切れても見えるように、呼び名とは別に置く） */}
          {active(s) && <span className="player-chip-turn">{tag}</span>}
          {scores && (
            <span className="player-chip-score">
              {scores[s]}
              {unit && <small>{unit}</small>}
            </span>
          )}
          {notes?.[s] && <span className="player-chip-note">{notes[s]}</span>}
        </li>
      ))}
    </ul>
  );
}

/** 番の案内と降参ボタンの欄（点数やメモは PlayerChips の自分の札に出る） */
export function MyBar({ labels, myPlayer, turn, actors, hint, status, canResign, onResign }: PlayerPanelProps) {
  const names = useSeatNames(labels);
  if (myPlayer === null) return null;
  if (status !== undefined) {
    return (
      <div className={`my-bar seat-c${myPlayer}`}>
        <span className="my-bar-label" aria-live="polite">
          <strong>{status}</strong>
          {hint && <span>{hint}</span>}
        </span>
        {canResign && <ResignButton onResign={onResign} />}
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
      <span className="my-bar-label" aria-live="polite">
        {/* key：自分の番になるたびに付け直して、「あなたの番」がぽんと出る動きをやり直す */}
        <strong key={myTurn ? "turn" : "wait"}>{myTurn ? "あなたの番" : waiting}</strong>
        {myTurn && hint && <span>{hint}</span>}
      </span>
      {canResign && <ResignButton onResign={onResign} />}
    </div>
  );
}

/**
 * 盤の下にまとめる、遊ぶ人の欄（みんなの札＋番の案内と降参）。
 * 欄の高さはいつも同じ（盤の大きさを状況で変えない）。ゲームが終わると、結果が番の案内の欄の位置から上に重なって出る
 */
export function PlayerInfo({
  hideChips,
  ...props
}: PlayerPanelProps & {
  /** みんなの札を出さない（任意。札がなくても誰の番か分かり、点数もないゲーム用。例：いぬねこ将棋） */
  hideChips?: boolean;
}) {
  const result = useResultSlot();
  return (
    <div className="player-info">
      {/* 終わったら（降参で終わったときも）、だれの番でもない */}
      {!hideChips && <PlayerChips {...props} {...(result ? { turn: -1, actors: undefined } : {})} />}
      <div className="player-info-bar">
        {/* 結果が出ている間も、番の案内の欄は見えないまま場所を取って、高さを変えない */}
        <div className={result ? "is-hidden" : undefined} aria-hidden={result ? true : undefined}>
          <MyBar {...props} />
        </div>
        {result && <div className="result-dock">{result}</div>}
      </div>
    </div>
  );
}

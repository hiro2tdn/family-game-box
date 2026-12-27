import { createContext, useContext, useEffect, useRef, useState } from "react";

/**
 * ゲーム中の「今の様子」を、ほかの人の画面へ送り合う道（ゴースト用。履歴には入らない）。
 * 基盤（OnlinePlay）が用意して、部屋のサーバーを通してみんなへ配る。届かないこともある（決まりごとには使わない。見せるだけ）。
 * - send：自分の様子を送る（JSON にできる小さなもの）
 * - subscribe：ほかの人の様子を受け取る（seat はその人の席）。やめる関数を返す
 * 一人で CPU と遊ぶとき（画面の確認用）やテストでは、道がない（null）
 */
export interface LiveChannel {
  send(data: unknown): void;
  subscribe(fn: (seat: number, data: unknown) => void): () => void;
}

export const LiveContext = createContext<LiveChannel | null>(null);

/** 送る間隔（ミリ秒）。これより短い間隔では送らない（最後の様子は少し遅れて送る） */
export const LIVE_INTERVAL_MS = 100;

/**
 * ゴースト：自分の様子 mine を送り、ほかの人の様子（席 → 様子）を返す。
 * mine は毎回の描きかえで渡してよい（変わったときだけ、間をあけて送る）。null なら送らない。
 * on が false なら、送りも受け取りもしない（使わないゲームのある共通の画面用）。
 * 受け取る様子は、送り主のゲームが同じ形で送ったものだが、念のため使う側で確かめること
 */
export function useGhosts<T>(mine: T | null, on = true): Record<number, T> {
  const channel = useContext(LiveContext);
  const live = on ? channel : null;
  const [others, setOthers] = useState<Record<number, T>>({});
  useEffect(() => {
    if (!live) return;
    return live.subscribe((seat, data) => setOthers((o) => ({ ...o, [seat]: data as T })));
  }, [live]);

  const sent = useRef({ json: "", at: 0, timer: 0 });
  const json = mine === null ? "" : JSON.stringify(mine);
  useEffect(() => {
    const s = sent.current;
    if (!live || json === "" || json === s.json) return;
    const now = performance.now();
    window.clearTimeout(s.timer);
    const go = () => {
      s.json = json;
      s.at = performance.now();
      live.send(JSON.parse(json));
    };
    if (now - s.at >= LIVE_INTERVAL_MS) go();
    else s.timer = window.setTimeout(go, LIVE_INTERVAL_MS - (now - s.at));
  }, [live, json]);
  useEffect(() => () => window.clearTimeout(sent.current.timer), []);
  return others;
}

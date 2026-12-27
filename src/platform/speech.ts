/**
 * スマホ（ブラウザ）の声の聞き取り（Web Speech API）。声で答えるゲームで使う。
 * - 使えないブラウザ（Firefox など）や、マイクを許可していないときもあるので、使う側は声のほかの答え方も用意すること
 * - 声はこのアプリのサーバーには送らないが、ブラウザが聞き取りのために Google や Apple へ送ることがある（public/privacy.html）
 * - 始めるのはボタンを押したとき（iPhone は、押したときでないと許可を聞けない）
 */

/** ブラウザの声の聞き取りの、ここで使うところだけの型 */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

function recognitionClass(): (new () => Recognition) | null {
  const w = globalThis as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canListen = (): boolean => recognitionClass() !== null;

/** 聞き取りが終わったわけ：ok は聞こえた、silent は何も聞こえなかった、denied はマイクを使えない、failed は通信などの失敗 */
export type ListenEnd = "ok" | "silent" | "denied" | "failed";

/**
 * 1回聞き取る（声が途切れると、ブラウザが終わりにする）。
 * onText は聞き取りの途中で何度も、そこまでの文字の候補（よい順）を渡す。onEnd は終わったときに1回、最後の候補を渡す。
 * 返す関数でやめる（そのあとは何も呼ばない）
 */
export function listen(o: { onText: (texts: string[]) => void; onEnd: (end: ListenEnd, texts: string[]) => void }): () => void {
  const Class = recognitionClass();
  let live = true;
  let texts: string[] = [];
  let error: ListenEnd | null = null;
  const finish = () => {
    if (!live) return;
    live = false;
    o.onEnd(texts.length > 0 ? "ok" : (error ?? "silent"), texts);
  };
  if (!Class) {
    error = "denied";
    queueMicrotask(finish);
    return () => void (live = false);
  }
  const r = new Class();
  r.lang = "ja-JP";
  // つけたままにすると、Android では同じことばが何度も届くので、1回ずつ聞き取る
  r.continuous = false;
  r.interimResults = true;
  r.maxAlternatives = 5;
  r.onresult = (e) => {
    if (!live) return;
    const results = Array.from(e.results);
    // いくつかに分かれて届いたら、つなげて1つにする
    texts = results.length === 1 ? Array.from(results[0], (a) => a.transcript) : [results.map((x) => x[0]?.transcript ?? "").join(" ")];
    texts = texts.filter((t) => t.trim() !== "");
    if (texts.length > 0) o.onText(texts);
  };
  r.onerror = (e) => {
    error = e.error === "no-speech" || e.error === "aborted" ? "silent" : e.error === "network" ? "failed" : "denied";
  };
  r.onend = finish;
  try {
    r.start();
  } catch {
    error = "failed";
    queueMicrotask(finish);
  }
  return () => {
    if (!live) return;
    live = false;
    try {
      r.abort();
    } catch {
      // もう止まっている
    }
  };
}

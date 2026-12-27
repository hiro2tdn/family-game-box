import { DECIMALS } from "../pi/digits";

/**
 * 声の聞き取り（文字）から数字を読み取り、円周率のどこまで合っているかを調べる。
 * 聞き取りは「1415」「1 4 1 5」「一四一五」「いちよんいちご」「3.14」などいろいろな形で届き、同じ読みの漢字になることもある
 */

/** 声に出す数字の全部（最初は「3」。i 番目（1 から）が小数点以下 i 桁目） */
const ALL = "3" + DECIMALS;

/** 読み取れなかったところのしるし */
export const UNKNOWN = "?";

/** 数字の読み方と、聞き取りで出やすい同じ読みの漢字 */
const READINGS: Record<string, string[]> = {
  "0": ["ぜろ", "れい", "まる", "おう", "零", "〇", "○", "例", "霊", "礼", "丸"],
  "1": ["いち", "いっ", "一", "壱", "位置"],
  "2": ["にい", "に", "二", "弐", "荷"],
  "3": ["さん", "三", "参", "山", "酸", "産"],
  "4": ["よん", "よっ", "よ", "しい", "し", "四", "市", "氏", "死", "詩"],
  "5": ["ごう", "ごお", "ご", "五", "後", "語", "午", "御", "碁"],
  "6": ["ろく", "ろっ", "六", "録", "禄"],
  "7": ["なな", "しち", "七", "奈々", "菜々"],
  "8": ["はち", "はっ", "八", "蜂", "鉢"],
  "9": ["きゅう", "きゅ", "くう", "く", "九", "急", "球", "級", "旧", "救", "宮", "給", "休", "区", "苦", "句"],
};
/** 数字ではないので読み飛ばすことば（小数点、言いよどみ、数字を日付や時刻のように書いたときの字） */
const SKIP = ["てん", "点", "こんま", "えーっと", "えーと", "えっと", "ええと", "えー", "あー", "うーん", "うん", "んー", "あの", "その", "百", "千", "万", "億", "兆", "年", "月", "日", "時", "分", "秒", "円", "番", "号"];

/** 長いことばから順に当てはめる（「しち」を「し」と「ち」に分けないように） */
const WORDS: [string, string][] = [
  ...Object.entries(READINGS).flatMap(([d, words]) => words.map((w): [string, string] => [w, d])),
  ...SKIP.map((w): [string, string] => [w, ""]),
].sort((a, b) => b[0].length - a[0].length);

/** 聞き取った文字を数字の並びにする（読み取れないところは「?」1つ） */
export function digitsIn(text: string): string {
  let t = text
    .normalize("NFKC")
    // カタカナはひらがなに
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    // 「十四」は 14、「二十」は 20、「二十六」は 26
    .replace(/十/g, (_, i: number, all: string) => {
      const isDigit = (c: string | undefined) => !!c && /[0-9一二三四五六七八九]/.test(c);
      return (isDigit(all[i - 1]) ? "" : "1") + (isDigit(all[i + 1]) ? "" : "0");
    });
  let out = "";
  while (t.length > 0) {
    if (/^\d/.test(t)) {
      out += t[0];
      t = t.slice(1);
      continue;
    }
    const word = WORDS.find(([w]) => t.startsWith(w));
    if (word) {
      out += word[1];
      t = t.slice(word[0].length);
      continue;
    }
    // 空白・記号・のばす音は読み飛ばす
    if (/^[\s\p{P}\p{S}ーっ]/u.test(t)) {
      t = t.slice(1);
      continue;
    }
    if (!out.endsWith(UNKNOWN)) out += UNKNOWN;
    t = t.slice([...t][0].length);
  }
  return out;
}

export interface Judged {
  /** 合っていた桁の数（小数点以下。もとの pos より小さくはならない） */
  reach: number;
  /** はっきり違う数字が聞こえたら、その数字。合っていた・聞き取れなかったなら null */
  wrong: string | null;
}

/** 前から言い直したとみなすのに要る、合っている数字の数 */
const REPEAT = 3;

/**
 * pos 桁まで言えた人の、次のことば（聞き取った文字）を調べる。
 * 続きから言っても、少し前や「3.14」から言い直してもよい（3つ以上合っていれば、そこから言い直したとみなす）。
 * 読み取れないところのあとで合わなくなったら、聞き取りのせいかもしれないので間違いにしない
 */
export function judge(pos: number, text: string): Judged {
  const heard = digitsIn(text);
  /** start 番目の数字から言ったとして、どこまで合うか */
  const from = (start: number) => {
    let at = start;
    let unclear = false;
    for (const c of heard) {
      if (at >= ALL.length) break;
      if (c === UNKNOWN) unclear = true;
      else if (c === ALL[at]) at++;
      else return { at, wrong: unclear ? null : c, clean: false };
    }
    return { at, wrong: null, clean: true };
  };
  let best = from(pos + 1);
  for (let start = 0; start <= pos; start++) {
    const r = from(start);
    const matched = r.at - start;
    // 最初だけは「3」の1つでも、「3.」から言い始めたとみなす
    if (matched < REPEAT && !(pos === 0 && matched > 0)) continue;
    if (r.at <= pos) {
      // 前に言えたところの言い直しだけ。途中で合わなくなったのは、聞きまちがい
      if (best.at === pos + 1 && best.wrong !== null) best = { ...best, wrong: null };
    } else if (r.at > best.at || (r.at === best.at && best.wrong !== null && r.wrong === null)) best = r;
  }
  return { reach: Math.max(pos, best.at - 1), wrong: best.wrong };
}

/**
 * 1回の聞き取りの終わりに、候補（同じ声の、ほかの読み取り方）の中から一番よいものを選ぶ。
 * progress は聞き取りの途中で合っていた桁の数（あとから読み取りが変わっても、へらさない）
 */
export function judgeAll(pos: number, texts: readonly string[], progress = pos): Judged {
  let best: Judged = { reach: pos, wrong: null };
  texts.forEach((t, i) => {
    const j = judge(pos, t);
    if (i === 0 || j.reach > best.reach || (j.reach === best.reach && j.wrong === null)) best = j;
  });
  return best.reach < progress ? { reach: progress, wrong: null } : best;
}

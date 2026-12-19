/**
 * 名前に使えない言葉（悪口・おどし・性的な言葉・差別の言葉）。部屋のサーバーとスマホで同じものを使う（room-protocol.ts の cleanName）。
 * 名前は短い（NAME_MAX 文字）ので、ふつうの名前にまぎれにくい言葉だけを入れる。
 * 比べる前に、名前もこの一覧も normalizeForCheck で同じ形にする（カタカナはひらがな、全角は半角、英字は小文字、記号や空白は取る）
 */

/** 名前のどこかに入っていたら使えない言葉 */
const CONTAINS = [
  // おどし・悪口
  "しね", "しんで", "ころす", "ころせ", "ころして", "きえろ", "ばか", "あほ", "ぶす", "でぶ", "きもい", "きしょい", "うざい",
  "死ね", "死んで", "殺す", "殺せ", "消えろ", "馬鹿", "阿呆", "糞", "屑", "野郎",
  // 性的な言葉
  "ちんこ", "ちんぽ", "まんこ", "おっぱい", "せっくす", "えろ", "れいぷ", "へんたい", "ちかん", "やりまん", "やりちん",
  "変態", "痴漢", "強姦", "売春", "陰茎",
  // 差別の言葉
  "きちがい", "きちがえ", "がいじ", "ちょん", "しなじん", "めくら", "つんぼ", "かたわ",
  "気違い", "基地外", "池沼", "支那",
  // 英語
  "fuck", "fuk", "shit", "bitch", "cunt", "dick", "cock", "pussy", "porn", "sex", "rape", "nigg", "fag", "kill", "slut", "whore", "bastard",
];

/** 名前全体がこれと同じなら使えない言葉（ほかの言葉の一部になりやすいもの） */
const EXACT = ["ass", "die", "fu", "くず", "うんこ", "うんち", "ごみ", "かす"];

const SMALL = "ぁぃぅぇぉっゃゅょゎ";
const LARGE = "あいうえおつやゆよわ";

/** 比べるための形：全角・半角をそろえ、英字は小文字、カタカナはひらがな、小さい字は大きい字、長音・記号・空白・数字は取る */
export function normalizeForCheck(s: string): string {
  return Array.from(s.normalize("NFKC").toLowerCase())
    .map((c) => {
      const code = c.codePointAt(0)!;
      // カタカナ → ひらがな
      const h = code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : c;
      const k = SMALL.indexOf(h);
      return k >= 0 ? LARGE[k] : h;
    })
    .filter((c) => /[a-z\u3041-\u3096\u4e00-\u9fff]/.test(c))
    .join("");
}

const CONTAINS_N = CONTAINS.map(normalizeForCheck);
const EXACT_N = EXACT.map(normalizeForCheck);

/** 名前に使えない言葉が入っているか */
export function isBadName(name: string): boolean {
  const n = normalizeForCheck(name);
  if (!n) return false;
  return EXACT_N.includes(n) || CONTAINS_N.some((w) => n.includes(w));
}

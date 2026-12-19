/** 名前に使えない言葉（src/shared/badwords.ts）：入っていたら名前なしにする。ふつうの名前ははじかない */
import { expect, test } from "vitest";
import { isBadName } from "../src/shared/badwords";
import { cleanName, DEFAULT_NAMES, nameWarning } from "../src/shared/room-protocol";
import { COLOR_NAMES } from "../src/platform/online/sync";

test("使えない言葉は、書き方を変えてもはじく（カタカナ・半角・空白・記号・大文字）", () => {
  for (const name of ["しね", "シネ", "ｼﾈ", "し ね", "し・ね", "おまえしね", "バカ", "ﾊﾞｶ", "死ね", "fuck", "FUCK", "Ｆｕｃｋ", "f u c k", "ass", "うんこ", "ウンコ"]) {
    expect(isBadName(name), name).toBe(true);
    expect(cleanName(name), name).toBe("");
    expect(nameWarning(name), name).not.toBe("");
  }
});

test("ふつうの名前ははじかない", () => {
  const names = [...DEFAULT_NAMES, ...COLOR_NAMES, "たろう", "はなこ", "ひろし", "まさし", "よしこ", "ちかこ", "かすみ", "くずは", "あきら", "ゆうき", "けんた", "さくら", "むぎお", "ママ", "パパ", "ばあば", "じいじ", "おにいちゃん", "Taro", "Hana", "class", "Diego", "123"];
  for (const name of names) {
    expect(isBadName(name), name).toBe(false);
    expect(cleanName(name), name).toBe(name.slice(0, 6));
  }
});

/**
 * 竹の牌（1〜9）だけの麻雀の、手の形と役の計算（React なし）。
 * 牌は 1〜9 の数。枚数は counts[1..9]（counts[0] は使わない）で数える
 */
export const KINDS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
/** 同じ牌の枚数 */
export const COPIES = 4;

export const countsOf = (tiles: readonly number[]): number[] => {
  const c: number[] = Array(10).fill(0);
  for (const t of tiles) c[t]++;
  return c;
};

/** 面子：seq は順子（tile は一番小さい牌）、そうでなければ刻子 */
export interface Meld {
  seq: boolean;
  tile: number;
}
interface Split {
  pair: number;
  melds: Meld[];
}

function meldSets(c: number[], from: number): Meld[][] {
  let t = from;
  while (t <= 9 && c[t] === 0) t++;
  if (t > 9) return [[]];
  const out: Meld[][] = [];
  if (c[t] >= 3) {
    c[t] -= 3;
    for (const rest of meldSets(c, t)) out.push([{ seq: false, tile: t }, ...rest]);
    c[t] += 3;
  }
  if (t <= 7 && c[t + 1] > 0 && c[t + 2] > 0) {
    c[t]--;
    c[t + 1]--;
    c[t + 2]--;
    for (const rest of meldSets(c, t)) out.push([{ seq: true, tile: t }, ...rest]);
    c[t]++;
    c[t + 1]++;
    c[t + 2]++;
  }
  return out;
}

/** 「頭1つ＋面子」への分け方を全部（counts は計算のあと元に戻る） */
function splitsOf(c: number[]): Split[] {
  return KINDS.flatMap((p) => {
    if (c[p] < 2) return [];
    c[p] -= 2;
    const found = meldSets(c, 1).map((melds) => ({ pair: p, melds }));
    c[p] += 2;
    return found;
  });
}

const isSevenPairs = (c: number[]) => KINDS.filter((t) => c[t] === 2).length === 7;

/** 14枚であがりの形か */
export function isWin(tiles: readonly number[]): boolean {
  if (tiles.length !== 14) return false;
  const c = countsOf(tiles);
  return isSevenPairs(c) || splitsOf(c).length > 0;
}

/** 13枚の待ち（あと1枚であがれる牌。自分で4枚とも持っている牌は入れない） */
export function waitsOf(hand: readonly number[]): number[] {
  const c = countsOf(hand);
  return KINDS.filter((t) => c[t] < COPIES && isWin([...hand, t]));
}

/** あがったときの様子 */
export interface WinContext {
  tsumo: boolean;
  riichi: boolean;
  doubleRiichi: boolean;
  ippatsu: boolean;
  /** 山の最後の牌でのあがり（ツモなら海底、ロンなら河底） */
  last: boolean;
  /** 配られてすぐのツモあがり（親は天和、子は地和） */
  first: "dealer" | "other" | null;
}
export interface Yaku {
  name: string;
  /** 翻（役満は 13） */
  han: number;
}
export interface Score {
  yaku: Yaku[];
  han: number;
  /** 「跳満」など */
  rank: string;
  points: number;
}
export const YAKUMAN = 13;

/** 翻から点（どのあがりも清一色の6翻以上なので、跳満から） */
export function pointsOf(han: number, dealer: boolean): { rank: string; points: number } {
  const [rank, base] = han >= YAKUMAN ? ["役満", 32000] : han >= 11 ? ["三倍満", 24000] : han >= 8 ? ["倍満", 16000] : ["跳満", 12000];
  return { rank: rank as string, points: (base as number) * (dealer ? 1.5 : 1) };
}

/** 分け方1つと、あがり牌の入り方1つ（at：-1 は頭、0〜3 は面子）の役 */
function shapeYaku({ pair, melds }: Split, at: number, win: number, tsumo: boolean): Yaku[] {
  const out: Yaku[] = [];
  const seqs = melds.filter((m) => m.seq).map((m) => m.tile);
  const triplets = melds.length - seqs.length;
  // ロンであがった牌が入った刻子は、暗刻に数えない
  const concealed = melds.filter((m, i) => !m.seq && (tsumo || i !== at)).length;
  if (concealed === 4) return [{ name: "四暗刻", han: YAKUMAN }];
  const m = at >= 0 ? melds[at] : null;
  if (triplets === 0 && m && ((win === m.tile && m.tile <= 6) || (win === m.tile + 2 && m.tile >= 2))) out.push({ name: "平和", han: 1 });
  const same = KINDS.reduce((n, t) => n + Math.floor(seqs.filter((x) => x === t).length / 2), 0);
  if (same === 2) out.push({ name: "二盃口", han: 3 });
  else if (same === 1) out.push({ name: "一盃口", han: 1 });
  if ([1, 4, 7].every((t) => seqs.includes(t))) out.push({ name: "一気通貫", han: 2 });
  if (triplets === 4) out.push({ name: "対々和", han: 2 });
  if (concealed === 3) out.push({ name: "三暗刻", han: 2 });
  const edge = (x: Meld) => (x.seq ? x.tile === 1 || x.tile === 7 : x.tile === 1 || x.tile === 9);
  if ((pair === 1 || pair === 9) && melds.every(edge)) out.push({ name: "純全帯么九", han: 3 });
  return out;
}

const hanOf = (yaku: readonly Yaku[]) => yaku.reduce((n, y) => n + y.han, 0);

/** あがりの役と点。一番高くなる分け方で数える。hand は13枚、win はあがり牌。あがりの形でなければ null */
export function scoreOf(hand: readonly number[], win: number, ctx: WinContext, dealer: boolean): Score | null {
  const tiles = [...hand, win];
  if (!isWin(tiles)) return null;
  const c = countsOf(tiles);
  const shapes: Yaku[][] = splitsOf(c).flatMap((sp) => {
    const at = sp.melds.flatMap((m, i) => ((m.seq ? win >= m.tile && win <= m.tile + 2 : win === m.tile) ? [i] : []));
    return [...(sp.pair === win ? [-1] : []), ...at].map((i) => shapeYaku(sp, i, win, ctx.tsumo));
  });
  if (isSevenPairs(c)) shapes.push([{ name: "七対子", han: 2 }]);
  const shape = shapes.reduce((a, b) => (hanOf(b) > hanOf(a) ? b : a));

  // 役満があれば、役満だけを数える（重なっても1つ分の点）
  const big: Yaku[] = [];
  if (ctx.first) big.push({ name: ctx.first === "dealer" ? "天和" : "地和", han: YAKUMAN });
  if (c[1] >= 3 && c[9] >= 3 && KINDS.every((t) => c[t] > 0)) big.push({ name: "九蓮宝燈", han: YAKUMAN });
  if ([1, 5, 7, 9].every((t) => c[t] === 0)) big.push({ name: "緑一色", han: YAKUMAN });
  big.push(...shape.filter((y) => y.han === YAKUMAN));
  if (big.length > 0) return { yaku: big, han: YAKUMAN, ...pointsOf(YAKUMAN, dealer) };

  const yaku: Yaku[] = [];
  if (ctx.doubleRiichi) yaku.push({ name: "ダブルリーチ", han: 2 });
  else if (ctx.riichi) yaku.push({ name: "リーチ", han: 1 });
  if (ctx.ippatsu) yaku.push({ name: "一発", han: 1 });
  if (ctx.tsumo) yaku.push({ name: "ツモ", han: 1 });
  if (ctx.last) yaku.push({ name: ctx.tsumo ? "海底" : "河底", han: 1 });
  if (c[1] === 0 && c[9] === 0) yaku.push({ name: "タンヤオ", han: 1 });
  yaku.push(...shape, { name: "清一色", han: 6 });
  const han = hanOf(yaku);
  return { yaku, han, ...pointsOf(han, dealer) };
}

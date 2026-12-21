import { randInt } from "../../platform/kit/cpu";
import { challengeRules } from "../../platform/kit/challenge";
import { seededRandom } from "../../platform/random";

/**
 * パンケーキタワー：上から次々に降ってくるパンケーキを、スマホを左右に傾けてお皿を動かし、受け止めて積む。
 * 真ん中が下のパンケーキからはみ出すと受け止められずに落ちる。ずれて積むと山がかたむき、重さを支えきれない段から上が崩れて落ちる。
 * 落とす（はみ出し・崩れ）のが MISSES 回になるか、全部降り終わったら終わり。お皿に残った枚数が点。
 * みんな同じ順のパンケーキ（ラウンドの種で決まる）に、同時に挑む。動きは画面の中だけで計算し、点だけ送る
 */

/** 遊ぶところの幅（位置はこの中の、パンケーキの真ん中） */
export const W = 100;
/** お皿の幅 */
export const PLATE_W = 44;
/** 1ラウンドに降ってくる枚数 */
export const COUNT = 30;
/** 何回落としたら終わりか */
export const MISSES = 3;
export const ROUNDS = 2;

export interface Drop {
  /** 落ち始める時刻（秒。ラウンドの始めから） */
  at: number;
  /** 降ってくる位置（真ん中） */
  x: number;
  /** 幅 */
  w: number;
  /** 落ちる速さ（幅/秒） */
  v: number;
}

/** そのラウンドに降ってくるパンケーキ（種で決まる。あとになるほど、間が短く、速く、細くなる） */
export function dropsOf(seed: number): Drop[] {
  const rand = seededRandom(seed);
  const out: Drop[] = [];
  let at = 0.4;
  for (let i = 0; i < COUNT; i++) {
    const k = i / (COUNT - 1);
    const w = randInt(rand, 34 - Math.round(k * 8), 40 - Math.round(k * 8));
    const x = w / 2 + 3 + rand() * (W - w - 6);
    out.push({ at: Math.round(at * 100) / 100, x: Math.round(x * 10) / 10, w, v: Math.round(48 + k * 46) });
    at += 1.7 - k * 0.75 + rand() * 0.3;
  }
  return out;
}

/** 積んだパンケーキ（dx はお皿の真ん中からのずれ） */
export interface Layer {
  dx: number;
  w: number;
}

/** 受け止められるか：降ってきたパンケーキの真ん中が、一番上（なければお皿）の上にあること */
export function catches(stack: readonly Layer[], dx: number): boolean {
  const top = stack.length > 0 ? stack[stack.length - 1] : { dx: 0, w: PLATE_W };
  return Math.abs(dx - top.dx) <= top.w / 2;
}

/**
 * 崩れるところ：どの段も、その上にのっている全部の重心（幅を重さとする）が、その段の上にないと崩れる。
 * 崩れる一番下の段の番号（そこから上が落ちる）を返す。崩れなければ -1
 */
export function toppleAt(stack: readonly Layer[]): number {
  let mass = 0;
  let moment = 0;
  let at = -1;
  for (let i = stack.length - 1; i >= 0; i--) {
    mass += stack[i].w;
    moment += stack[i].w * stack[i].dx;
    const c = moment / mass;
    const below = i > 0 ? stack[i - 1] : { dx: 0, w: PLATE_W };
    if (Math.abs(c - below.dx) > below.w / 2) at = i;
  }
  return at;
}

export const rules = challengeRules({
  id: "pancake",
  name: "パンケーキタワー",
  description: "スマホを傾けてお皿を動かし、降ってくるパンケーキを受け止めて高く積む",
  category: "speed",
  howToPlay: [
    "上からパンケーキが降ってきます。スマホを左右に傾けるとお皿が動くので、一番上で受け止めてね。",
    "降ってきたパンケーキの真ん中が、一番上のパンケーキ（最初はお皿）からはみ出していると、受け止められずに落ちます。ずらして積むと山がかたむき、支えきれなくなると上から崩れて落ちます。",
    `${MISSES}回落とすか、${COUNT}枚降り終わったら終わり。お皿に残った枚数が点です。`,
  ],
  rounds: ROUNDS,
  min: 0,
  max: COUNT,
  unit: "枚",
  cpuScore: (rand) => 6 + Math.floor(rand() * 20),
});

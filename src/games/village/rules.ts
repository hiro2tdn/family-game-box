import { DUO_HOWTO, duoBase, duoRules, other, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import {
  armyError, BATTLE_TICKS, brokenPercent, CASTLE_SHARE, copySide, canDrop, damageShare, dropUnit, NO_UNITS, SPELL_ROOM, startSide, stepSide, TICKS_PER_SEC, UNIT_ROOM, UNITS,
  type Army, type Side,
} from "./battle";
import { cpuArmy, cpuVillage, nextDrop } from "./cpu";
import { autoVillage, GRID, isReady, villageError, type Village } from "./village";

/**
 * 村攻めバトル：2人が自分の村（地形・壁・施設）を作り、相手の村を見て部隊を選び、同時に攻め合う。多くこわした人の勝ち。
 *
 * 段階（phase）：build（村作り。相手には見えない）→ army（相手の村を見て部隊選び）→ battle（同時に攻める）。前の2つは、2人とも done で次へ。
 * 戦いの時計は state.tick。サーバーは自分では時計を進めない：どの操作にもスマホの時刻（at）がついていて、そこまで進めてから操作をする。
 * 操作がないときは、画面が tick を送って進める。届くまでの間は、画面が同じ計算（advance）で先を見せる
 */
/** 1つの操作で進められる時間の上限（3秒） */
export const LEAD_MAX = 30;
/** 村作り・部隊選びの時間（秒。画面で計り、時間がきたら今のものに決める） */
export const BUILD_SECONDS = 150;
export const ARMY_SECONDS = 60;

export interface VillageState extends DuoBase {
  phase: "build" | "army" | "battle";
  done: boolean[];
  /** 席ごとの村（村作りの間、相手には見えない） */
  villages: Village[];
  /** 席ごとの、攻めに連れていく部隊（戦いが始まるまで、相手には見えない） */
  armies: Army[];
  tick: number;
  /** 席ごとの、攻めている様子（sides[p] は、席 p が攻めている相手の村。戦いの前は空） */
  sides: Side[];
}
export type VillageAction =
  | { type: "village"; village: Village; done: boolean }
  | { type: "army"; army: Army; done: boolean }
  | { type: "tick"; at: number }
  | { type: "drop"; at: number; kind: number; cell: number };

export const isOver = (s: VillageState) => s.phase === "battle" && (s.tick >= BATTLE_TICKS || s.sides.every((x) => x.doneAt >= 0));

/** 時刻 to まで進めた状態（元の状態は書き換えない） */
export function advance(s: VillageState, to: number): VillageState {
  if (s.phase !== "battle" || to <= s.tick || isOver(s)) return s;
  const next = { ...s, sides: s.sides.map(copySide) };
  while (next.tick < to && !isOver(next)) {
    next.tick++;
    for (const x of next.sides) stepSide(x, next.tick);
  }
  return next;
}

/** 勝ち負けを比べる数：こわした割合。同じなら、全部こわした人どうしは早さ、そうでなければ与えた攻撃 */
const scoreOf = (x: Side) => {
  const p = brokenPercent(x);
  return p * 1000 + (p === 100 ? BATTLE_TICKS - Math.max(0, x.doneAt) : damageShare(x));
};
const scoreText = (v: number) => {
  const p = Math.floor(v / 1000);
  return p === 100 ? `100%（${Math.ceil((BATTLE_TICKS - (v % 1000)) / TICKS_PER_SEC)}秒で全部）` : `${p}%`;
};

const no = (reason: string) => ({ ok: false as const, reason });
const setAt = <T>(list: readonly T[], i: number, v: T): T[] => list.map((x, k) => (k === i ? v : x));
const noArmy = (): Army => UNITS.map(() => 0);

export const rules = defineRules<VillageState, VillageAction, Record<string, never>>({
  id: "village",
  name: "村攻めバトル",
  description: "大砲や壁で自分だけの村を作り、相手の村の弱点をつく部隊と魔法で攻めこむ。多くこわした方の勝ち",
  category: "speed",
  ...duoRules(),
  realtime: true,
  howToPlay: [
    "① 村作り：施設と壁を好きな場所に置きます。数はみんな同じで、置き方が勝負です。相手には見えません。「おまかせ」で自動でも作れ、置いた施設はあとから指で引っぱって動かせます。",
    `② 攻め手選び：相手の村を見て、何で攻めるか決めます。部隊はコスト${UNIT_ROOM}まで、魔法は別にコスト${SPELL_ROOM}まで自由に選べます。その村が得意なものは、名前が赤くなります。`,
    `③ 戦い：2人同時に、相手の村を攻めます（${BATTLE_TICKS / TICKS_PER_SEC}秒）。部隊を選んで村のまわりを押すと、そこから出て、あとは自動で戦います。運はなく、同じ村に同じ攻め方をすれば結果も同じです。`,
    `多くこわした人の勝ち。城が${CASTLE_SHARE}%、残りはほかの施設の分です。2人とも全部こわしたら、早かった人の勝ち。`,
    "部隊は、壁をこわすより空いている道を通ろうとします。わざとすき間を空けて、施設の前へ誘導できます。",
    "魔法は、村の中の好きな場所に落とします。爆弾は固まった施設をまとめて攻撃、回復は味方を治し、氷は施設を止めます。",
    DUO_HOWTO,
  ],
  // 置き方ごとに、いろいろな攻め方の自動対戦で確かめたことだけを書く（docs/games/duo.md の Tips。数字を変えたら測り直す）
  tips: [
    {
      title: "守りのコツ",
      lines: [
        "施設を城のまわりに固めると、どの部隊にも強い守りになります。弱点は爆弾で、2つ落とされるとまとめてこわされます。",
        "施設を離して置くと、爆弾でまとめてこわされません。そのかわり1つずつねらわれやすく、端に置くほどゴーレムとモグラに弱くなります。",
        "城を端やすみに置くと、モグラと剣士にすぐ届かれます。真ん中寄りの方が安全です。",
        "迫撃砲は真ん中寄りに置くと、広い範囲に届いて強くなります。すぐ近くの敵は撃てないので、大砲や弓やぐらを近くに置いて守ります。",
        "対空砲も真ん中寄りがおすすめ。すみに置くと、反対側からコウモリに攻めこまれます。",
        "壁は、村の外側に並べるより、城のまわりに置く方が役に立ちます。特に弓使いに強くなります。コウモリは壁では止められません。",
        "大砲はゴーレムに、迫撃砲は集まった剣士や弓使いに強い施設です。弓やぐらは空にも撃てますが、固いゴーレムは苦手です。",
      ],
    },
    {
      title: "攻めのコツ",
      lines: [
        "施設が固まっている村には、爆弾2つ。",
        "城が端やすみにある村には、モグラか剣士。",
        "対空砲が端にある村には、反対側からコウモリ。",
        "壁が少ない村や、外側にしかない村には、剣士やゴーレム。",
        "剣士とゴーレムは、何か所かに分けて出す方が強くなります。弓使い・モグラ・コウモリは、1か所に集める方が強くなります。",
        "1か所に集めると、回復がまとめて効きます。でも迫撃砲と対空砲は、一緒に当たった人数が多いほど1発が強くなります。",
      ],
    },
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, _players, names) => ({
    ...duoBase(names),
    phase: "build",
    done: [false, false],
    villages: [0, 1].map((p) => autoVillage(seededRandom(mixSeed(seed, 10 + p)))),
    armies: [noArmy(), noArmy()],
    tick: 0,
    sides: [],
  }),
  applyAction: (s, a, player) => {
    if (isOver(s)) return no("ゲームはもう終わっています");
    if (player !== 0 && player !== 1) return no("その操作はできません");
    if (a?.type === "village" || a?.type === "army") {
      if (typeof a.done !== "boolean") return no("その操作はできません");
      if (s.phase !== (a.type === "village" ? "build" : "army") || s.done[player]) return no("もう決めました");
      const done = setAt(s.done, player, a.done);
      const both = done.every(Boolean);
      if (a.type === "village") {
        const bad = villageError(a.village);
        if (bad) return no(bad);
        if (a.done && !isReady(a.village)) return no("施設を全部置いてください");
        const villages = setAt(s.villages, player, [...a.village]);
        return { ok: true, state: both ? { ...s, villages, phase: "army", done: [false, false] } : { ...s, villages, done } };
      }
      const bad = armyError(a.army);
      // 選んでいる途中は、まだ部隊がなくてもよい
      if (bad && !(!a.done && bad === NO_UNITS)) return no(bad);
      const armies = setAt(s.armies, player, [...a.army]);
      if (!both) return { ok: true, state: { ...s, armies, done } };
      return { ok: true, state: { ...s, armies, done, phase: "battle", sides: [0, 1].map((p) => startSide(s.villages[other(p)], armies[p])) } };
    }
    if (a?.type !== "tick" && a?.type !== "drop") return no("その操作はできません");
    if (s.phase !== "battle" || !Number.isInteger(a.at)) return no("その操作はできません");
    const now = advance(s, Math.min(a.at, s.tick + LEAD_MAX));
    if (a.type === "tick") return a.at > s.tick ? { ok: true, state: now } : no("もう進んでいます");
    if (!Number.isInteger(a.kind) || !(s.sides[player].stock[a.kind] > 0)) return no("その部隊はもうありません");
    if (!Number.isInteger(a.cell) || a.cell < 0 || a.cell >= GRID * GRID || !canDrop(a.kind, a.cell)) return no("そこには出せません");
    // 進めている間に勝負がついたら、時間だけ進める
    if (isOver(now)) return { ok: true, state: now };
    const side = copySide(now.sides[player]);
    dropUnit(side, a.kind, a.cell, now.tick);
    return { ok: true, state: { ...now, sides: setAt(now.sides, player, side) } };
  },
  view: (s, seat) => {
    const hide = <T>(list: T[], blank: T) => list.map((x, p) => (p === seat ? x : blank));
    if (s.phase === "build") return { ...s, villages: hide(s.villages, s.villages[0].map(() => 0)) };
    if (s.phase === "army") return { ...s, armies: hide(s.armies, noArmy()) };
    return s;
  },
  getTurn: () => -1,
  getActors: (s) => (isOver(s) ? [] : [0, 1].filter((p) => s.phase === "battle" || !s.done[p])),
  // 途中の村・部隊（読み込み直したときのために送る）と、時計の知らせ
  quietAction: (a) => a?.type === "tick" || ((a?.type === "village" || a?.type === "army") && !a.done),
  getResult: (s) =>
    isOver(s) ? rankResult(s.sides.map(scoreOf), (i) => labelOf(s.names, i), "", "相手の村をこわした割合", false, scoreText) : null,
  cpuAction: (s, p, seed, level) => {
    if (s.phase === "build") return { type: "village", village: cpuVillage(seed, level), done: true };
    if (s.phase === "army") return { type: "army", army: cpuArmy(s.villages[other(p)], seed, level), done: true };
    const side = s.sides[p];
    // 一度に全部は出さず、少しずつ出す
    const next = side.doneAt < 0 && side.nextId * 6 <= s.tick ? nextDrop(side, s.armies[p]) : null;
    return next ? { type: "drop", at: s.tick, ...next } : { type: "tick", at: s.tick + 5 };
  },
});

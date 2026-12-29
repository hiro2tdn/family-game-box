import { describe, expect, test, vi } from "vitest";
import { ARCHER, armyError, BALLOON, BAT, BATTLE_TICKS, DRAGON, LIGHTNING, brokenPercent, canAdd, CELL, GIANT, HEAL, FREEZE, isEdge, isSpell, isUnder, MINER, nearestEdge, startSide, BARBARIAN, spellCost, SPELL_ROOM, toGrid, UNIT_ROOM, unitCost, UNITS, type Army } from "../src/games/village/battle";
import { autoArmy, cpuArmy, cpuVillage, goodUnits, trialArmy, trialScore, tryAttack } from "../src/games/village/cpu";
import { advance, isOver, LEAD_MAX, rules, type VillageAction, type VillageState } from "../src/games/village/rules";
import { loadVillages } from "../src/games/village/saved";
import { autoVillage, CASTLE, dirOf, EMPTY, fillVillage, GRID, isTrap, isReady, ITEMS, put, restOf, seenVillage, SIZE, SWEEPER, sweeperOf, villageError, WALL, type Village } from "../src/games/village/village";
import { seededRandom } from "../src/platform/random";
import { GameHub, type HubState } from "../src/worker/hub";

/** 文字で村を作る：C 城 c 大砲 b 弓やぐら m 迫撃砲 a 対空砲 W 壁 t 魔法の塔 w 送風機（上向き） x 爆弾 y 対空爆弾 */
const map = (rows: string[]): Village => [...rows.join("")].map((ch) => ".CcbmaWtwxy".indexOf(ch));
/** まわりを t で囲んだ、施設3つの村 */
const ringed = (t: string) =>
  map([t.repeat(8), ...["......", ".c..b.", "......", "..C...", "......", ".m...."].map((r) => t + r + t), t.repeat(8)]);
const only = (kind: number): Army => UNITS.map((u, k) => (k === kind ? Math.floor(UNIT_ROOM / u.cost) : 0));
const attack = (v: Village, kind: number) => brokenPercent(tryAttack(v, only(kind)).side);

const act = (s: VillageState, p: number, a: VillageAction): VillageState => {
  const r = rules.applyAction(s, a, p);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};
const start = () => rules.createInitialState({}, 5, 2, []);
/** 戦いの始まり（村は、数の決まりを気にせずに試す） */
const toBattle = (v: Village, army: Army): VillageState => ({ ...start(), phase: "battle", villages: [v, v], armies: [army, army], sides: [startSide(v, army), startSide(v, army)] });

describe("村作り", () => {
  test("置く数はみんな同じ。決まった数をこえては置けず、城の上には置けない", () => {
    const v = map(["C.......", ...Array(7).fill("........")]);
    expect(villageError(v)).toBeNull();
    expect(isReady(v)).toBe(false);
    expect(villageError(v.map(() => EMPTY))).not.toBeNull();
    expect(villageError([...v, 0])).not.toBeNull();
    expect(villageError(v.map((x, i) => (i > 0 && i < 4 ? 2 : x)))).toBe("数が多すぎます");
    expect(put(v, 0, WALL)).toBeNull();
    let two = v;
    for (const c of [10, 20]) two = put(two, c, 2)!;
    expect(put(two, 30, 2)).toBeNull();
    const moved = put(v, 9, CASTLE)!;
    expect(moved.indexOf(CASTLE)).toBe(9);
    expect(moved.lastIndexOf(CASTLE)).toBe(9);
  });
  test("おまかせの村は、いつも全部の施設と壁を置く。途中の村は、置いてあるものを動かさずに残りを置く", () => {
    for (let i = 0; i < 200; i++) {
      const v = autoVillage(seededRandom(i));
      expect(villageError(v)).toBeNull();
      ITEMS.forEach((_, item) => item !== EMPTY && expect(restOf(v, item)).toBe(0));
    }
    const half = map(["C......c", ".......b", "WWWWWWWW", ...Array(5).fill("........")]);
    const whole = fillVillage(half, seededRandom(3));
    expect(isReady(whole)).toBe(true);
    half.forEach((x, c) => x > EMPTY && x < WALL && expect(whole[c]).toBe(x));
  });
});

describe("保存した村", () => {
  test("施設の数が増える前に保存した村は、足りないまま使える（足りない分は自分で置く）。こわれたデータは消える", () => {
    const v = autoVillage(seededRandom(4));
    const old = v.map((x, c) => (c === v.indexOf(4) ? EMPTY : x));
    expect(isReady(old)).toBe(false);
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ last: old, slots: [v, [1, 2], null, "x"] }) });
    const saved = loadVillages();
    vi.unstubAllGlobals();
    expect(saved.last).toEqual(old);
    expect(saved.slots).toEqual([v, null, null, null, null]);
  });
});

describe("相性", () => {
  test("歩く部隊は、ふさがっていれば壁をこわす。すき間があれば、壁をこわさずに回り道をする", () => {
    const at = (rows: string[], kind: number, ticks: number) => advance(act(toBattle(map(rows), only(kind)), 0, { type: "drop", at: 0, kind, cell: 4 }), ticks).sides[0];
    for (const k of [BARBARIAN, GIANT]) expect(tryAttack(ringed("W"), only(k)).side.land.filter((x) => x === WALL).length).toBeLessThan(28);
    const detour = at(["WWWW.WWW", "........", "...C....", ...Array(5).fill("........")], GIANT, 300);
    expect(detour.land.filter((x) => x === WALL)).toHaveLength(7);
    expect(detour.hp[toGrid(19)]).toBeLessThan(ITEMS[CASTLE].hp);
  });
  test("モグラと空の部隊は、壁をこわさずに通る", () => {
    for (const k of [MINER, BAT, BALLOON, DRAGON]) {
      const r = tryAttack(ringed("W"), only(k)).side;
      expect(r.land.filter((x) => x === WALL)).toHaveLength(28);
      expect(brokenPercent(r)).toBeGreaterThanOrEqual(40);
    }
  });
  test("雷は、3×3マスの施設にまとめて当たり、城と壁には効かない", () => {
    const v = map(["........", ".bcm....", ".aCW....", "........", ".....b..", "........", "........", "........"]);
    let s = toBattle(v, [1, 0, 0, 0, 0, 0, 0, 6, 0, 0]);
    expect(rules.applyAction(s, { type: "drop", at: 0, kind: LIGHTNING, cell: 0 }, 0).ok).toBe(false);
    for (let i = 0; i < 6; i++) s = act(s, 0, { type: "drop", at: 0, kind: LIGHTNING, cell: toGrid(18) });
    const side = advance(s, 20).sides[0];
    expect(side.guns.map((g) => g.cell)).toEqual([toGrid(37)]);
    expect(side.hp[toGrid(19)]).toBe(ITEMS[WALL].hp);
    expect(side.hp[toGrid(18)]).toBe(ITEMS[CASTLE].hp);
  });
  test("回復は範囲の中の部隊を治し、氷は範囲の中の施設を止める", () => {
    const v = map(["........", "...b....", ...Array(5).fill("........"), "C......."]);
    const play = (kind: number | null) => {
      let s = toBattle(v, [0, 0, 1, 0, 0, 0, 0, 0, 1, 1]);
      s = act(s, 0, { type: "drop", at: 0, kind: GIANT, cell: 4 });
      if (kind !== null) s = act(s, 0, { type: "drop", at: 5, kind, cell: toGrid(11) });
      return advance(s, 45).sides[0].units[0].hp;
    };
    expect(play(HEAL)).toBeGreaterThan(play(null));
    expect(play(FREEZE)).toBeGreaterThan(play(null));
  });
  test("対空砲は空の部隊に、迫撃砲は弓使いに強い。大砲は空に撃てない", () => {
    const six = (g: string) => map(["........", "........", `..${g}..${g}..`, "........", `..${g}C.${g}..`, "........", `..${g}..${g}..`, "........"]);
    expect(attack(six("a"), BARBARIAN)).toBe(100);
    expect(attack(six("a"), BALLOON)).toBeLessThan(40);
    expect(attack(six("c"), BALLOON)).toBe(100);
    expect(attack(six("b"), ARCHER)).toBeGreaterThan(attack(six("m"), ARCHER));
  });
  test("範囲攻撃は、迫撃砲・魔法の塔・罠だけ。ほかの施設は1人だけに当たる", () => {
    /** 3人を同じところに出したとき、最初の攻撃を受けた人数 */
    const hurt = (gun: string, kind: number) => {
      const v = map(["........", gun === "m" ? "........" : `...${gun}....`, "........", "........", gun === "m" ? "...m...." : "........", "........", "........", "...C...."]);
      let s = toBattle(v, UNITS.map((_, k) => (k === kind ? 3 : 0)));
      for (let i = 0; i < 3; i++) s = act(s, 0, { type: "drop", at: 0, kind, cell: 4 });
      for (let t = 1; t < 90; t++) {
        s = advance(s, t);
        const n = s.sides[0].units.filter((u) => u.hp < UNITS[kind].hp).length + 3 - s.sides[0].units.length;
        if (n) return n;
      }
      return 0;
    };
    for (const [gun, kind] of [["c", BARBARIAN], ["b", BARBARIAN], ["b", BAT], ["a", BALLOON]] as const) expect(hurt(gun, kind)).toBe(1);
    for (const [gun, kind] of [["m", BARBARIAN], ["t", BARBARIAN], ["t", BAT], ["x", BARBARIAN], ["y", BAT]] as const) expect(hurt(gun, kind)).toBe(3);
    // 地上用と空用は、相手が違えばはたらかない
    for (const [gun, kind] of [["c", BAT], ["m", BAT], ["x", BAT], ["a", BARBARIAN], ["y", BARBARIAN]] as const) expect(hurt(gun, kind)).toBe(0);
  });
  test("罠は、固まって踏むとまとめてやられ、離れていれば1人だけですむ", () => {
    const lost = (trap: string, kind: number, cells: number[]) => {
      const v = map(["........", `...${trap}....`, ...Array(5).fill("........"), "...C...."]);
      let s = toBattle(v, UNITS.map((_, k) => (k === kind ? 3 : 0)));
      for (const cell of cells) s = act(s, 0, { type: "drop", at: 0, kind, cell });
      s = advance(s, 60);
      expect(s.sides[0].sprung.length).toBe(1);
      return 3 - s.sides[0].units.length;
    };
    for (const [trap, kind] of [["x", BARBARIAN], ["y", BAT]] as const) {
      expect(lost(trap, kind, [4, 4, 4])).toBe(3);
      expect(lost(trap, kind, [4, 0, 9])).toBe(1);
    }
  });
  test("送風機は、向いている側の空の部隊だけを押し戻す。攻撃はしない", () => {
    const far = (dir: number, kind: number) => {
      const v = map(["........", "........", "........", "...w....", ...Array(3).fill("........"), "...C...."]).map((x) => (x === SWEEPER ? sweeperOf(dir) : x));
      let s = act(toBattle(v, only(kind)), 0, { type: "drop", at: 0, kind, cell: 4 });
      s = advance(s, 12);
      const u = s.sides[0].units[0];
      expect(u.hp).toBe(UNITS[kind].hp);
      return u.y;
    };
    expect(far(0, DRAGON)).toBeLessThan(far(2, DRAGON));
    expect(far(1, DRAGON)).toBe(far(2, DRAGON));
    expect(far(0, BARBARIAN)).toBe(far(2, BARBARIAN));
    // 向きが違っても、合わせて2つまで。4回まわすと元の向き
    expect([0, 1, 2, 3].map((d) => dirOf(sweeperOf(d)))).toEqual([0, 1, 2, 3]);
    expect(sweeperOf(4)).toBe(SWEEPER);
    expect(villageError(map(["Cww.....", ...Array(7).fill("........")]).map((x, c) => (c === 2 ? sweeperOf(1) : x)))).toBeNull();
    expect(villageError(map(["Cwww....", ...Array(7).fill("........")]).map((x, c) => (c === 2 ? sweeperOf(1) : x)))).not.toBeNull();
  });
  test("「おまかせ」の部隊は、村に合ったもの", () => {
    // 施設を固めた村では、雷も得意
    expect(goodUnits(map(["........", "..bcm...", "..aC....", ...Array(5).fill("........")]))).toContain(LIGHTNING);
    for (let i = 0; i < 20; i++) {
      const v = autoVillage(seededRandom(i + 40));
      const good = goodUnits(v);
      expect(good.length).toBeGreaterThanOrEqual(2);
      const units = good.filter((k) => !isSpell(k));
      for (const k of UNITS.keys()) {
        if (isSpell(k)) continue;
        expect(armyError(trialArmy(k))).toBeNull();
        if (!units.includes(k)) expect(trialScore(v, k)).toBeLessThanOrEqual(Math.min(...units.map((g) => trialScore(v, g))));
      }
    }
    for (let i = 0; i < 30; i++) {
      const a = autoArmy(autoVillage(seededRandom(i)), seededRandom(i + 99));
      expect(armyError(a)).toBeNull();
      expect(unitCost(a)).toBeGreaterThan(UNIT_ROOM - 2);
      expect(spellCost(a)).toBe(SPELL_ROOM);
    }
  });
  test("魔法は、どう組み合わせても枠をちょうど使い切れる", () => {
    const room = (a: Army) => SPELL_ROOM - spellCost(a);
    for (const kind of [LIGHTNING, HEAL, FREEZE])
      for (let n = 0; n * UNITS[kind].cost <= SPELL_ROOM; n++) {
        const a = UNITS.map((_, k) => (k === kind ? n : 0));
        expect(room(a) === 0 || canAdd(a, LIGHTNING)).toBe(true);
      }
  });
  test("モグラは進む間は攻撃されない", () => {
    const s = toBattle(ringed("W"), only(MINER));
    const after = advance(act(s, 0, { type: "drop", at: 0, kind: MINER, cell: 4 }), 10);
    const u = after.sides[0].units[0];
    expect(isUnder(u)).toBe(true);
    expect(u.hp).toBe(UNITS[MINER].hp);
  });
});

describe("ゲームの流れ", () => {
  test("2人とも決めると次へ進む。決めたあとは直せない。相手の村と部隊は、決まるまで見えない", () => {
    const v = autoVillage(seededRandom(1));
    expect(rules.applyAction(start(), { type: "village", village: map(["C.......", ...Array(7).fill("........")]), done: true }, 0).ok).toBe(false);
    let s = act(start(), 0, { type: "village", village: v, done: false });
    expect(s.done).toEqual([false, false]);
    s = act(s, 0, { type: "village", village: v, done: true });
    expect(rules.view!(s, 1).villages[0].every((x) => x === EMPTY)).toBe(true);
    expect(rules.view!(s, 0).villages[0]).toEqual(v);
    expect(rules.applyAction(s, { type: "village", village: v, done: true }, 0).ok).toBe(false);
    s = act(s, 1, { type: "village", village: v, done: true });
    expect(s.phase).toBe("army");
    // 相手の罠は見えない。自分の分は見える
    expect(rules.view!(s, 1).villages[0]).toEqual(seenVillage(v));
    expect(v.filter(isTrap)).toHaveLength(6);
    expect(rules.view!(s, 1).villages[0].some(isTrap)).toBe(false);
    expect(rules.view!(s, 0).villages[0]).toEqual(v);
    expect(rules.applyAction(s, { type: "army", army: UNITS.map(() => 0), done: true }, 0).ok).toBe(false);
    expect(rules.applyAction(s, { type: "army", army: UNITS.map(() => 9), done: true }, 0).ok).toBe(false);
    s = act(s, 0, { type: "army", army: only(BARBARIAN), done: true });
    expect(rules.view!(s, 1).armies[0].every((n) => n === 0)).toBe(true);
    s = act(s, 1, { type: "army", army: only(BALLOON), done: true });
    expect(s.phase).toBe("battle");
    expect(s.sides[0].stock).toEqual(only(BARBARIAN));
    // 戦いの間も、見つかるまで見えない（席1の村を攻めるのは席0）
    const seen = rules.view!(s, 0);
    expect([seen.sides[0].hidden, seen.villages[1].some(isTrap)]).toEqual([[], false]);
    expect([seen.sides[1].hidden.length, seen.villages[0]]).toEqual([6, v]);
  });

  test("部隊は村のまわりからだけ出せて、持っている数まで", () => {
    let s = toBattle(ringed("W"), [1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(rules.applyAction(s, { type: "drop", at: 0, kind: BARBARIAN, cell: toGrid(0) }, 0).ok).toBe(false);
    expect(rules.applyAction(s, { type: "drop", at: 0, kind: BALLOON, cell: 0 }, 0).ok).toBe(false);
    s = act(s, 0, { type: "drop", at: 0, kind: BARBARIAN, cell: 0 });
    expect(s.sides[0].units).toHaveLength(1);
    expect(s.sides[1].units).toHaveLength(0);
    expect(rules.applyAction(s, { type: "drop", at: 1, kind: BARBARIAN, cell: 0 }, 0).ok).toBe(false);
    for (let c = 0; c < GRID * GRID; c++) expect(isEdge(nearestEdge(c))).toBe(true);
  });

  test("何回に分けて進めても同じ状態になり、一度に進むのは LEAD_MAX まで", () => {
    let s = toBattle(ringed("W"), [1, 1, 1, 1, 1, 1, 0, 0, 1, 1]);
    for (const k of [0, 1, 2, 3, 4, 5, 8, 9]) s = act(s, 0, { type: "drop", at: 0, kind: k, cell: isSpell(k) ? toGrid(k) : k });
    let steps = s;
    for (let t = 1; t <= 300; t += 3) steps = advance(steps, t);
    expect(advance(steps, 300)).toEqual(advance(s, 300));
    expect(act(s, 1, { type: "tick", at: 5000 }).tick).toBe(LEAD_MAX);
    expect(rules.applyAction(s, { type: "tick", at: 0 }, 0).ok).toBe(false);
    // 部隊は盤の外に出ない
    for (const u of advance(s, 120).sides[0].units) for (const v of [u.x, u.y]) expect(v >= 0 && v <= (GRID - 1) * CELL).toBe(true);
  });

  test("運はない：同じ村に、同じ部隊を同じ場所・同じ時刻に出せば、席や種やほかの人の操作が違っても結果は同じ", () => {
    const army = [1, 1, 1, 0, 1, 1, 0, 0, 1, 1];
    for (let n = 0; n < 5; n++) {
      const v = autoVillage(seededRandom(n + 7));
      const play = (seed: number, seat: number, noise: boolean) => {
        let s = rules.createInitialState({}, seed, 2, []);
        for (const p of [0, 1]) s = act(s, p, { type: "village", village: v, done: true });
        for (const p of [0, 1]) s = act(s, p, { type: "army", army, done: true });
        let i = 0;
        for (let k = 0; k < army.length; k++)
          for (let m = 0; m < army[k]; m++, i++) {
            s = act(s, seat, { type: "drop", at: i * 6, kind: k, cell: isSpell(k) ? toGrid(i * 5) : (i * 3) % GRID });
            if (noise) s = act(s, 1 - seat, { type: "drop", at: i * 6 + 2, kind: k, cell: isSpell(k) ? toGrid(i) : 90 + (i % GRID) });
          }
        while (!isOver(s) && s.sides[seat].doneAt < 0) s = advance(s, s.tick + 7);
        return s.sides[seat];
      };
      const first = play(1, 0, false);
      expect(play(1, 0, false)).toEqual(first);
      expect(play(99, 1, true)).toEqual(first);
    }
  });

  test("多くこわした人の勝ち。時間がきたら終わる。部隊がいなくなった人は、相手を待つ", () => {
    let s = toBattle(ringed("W"), only(BARBARIAN));
    for (let i = 0; s.sides[0].stock[BARBARIAN] > 0; i++) s = act(s, 0, { type: "drop", at: i * 5, kind: BARBARIAN, cell: i % GRID });
    s = advance(s, BATTLE_TICKS + 50);
    expect(s.sides[0].doneAt).toBeGreaterThan(0);
    expect(s.tick).toBe(BATTLE_TICKS);
    expect(isOver(s)).toBe(true);
    expect(rules.getResult(s)?.winner).toBe(0);
  });

  test("城だけの村は、城をこわすと100%", () => {
    const side = startSide(map(["C.......", ...Array(SIZE - 1).fill("........")]), only(BARBARIAN));
    expect(brokenPercent(side)).toBe(0);
    side.land[toGrid(0)] = 0;
    expect(brokenPercent(side)).toBe(100);
  });
});

describe("CPU", () => {
  test("強いほど、罠の見えない村に、よく攻める部隊を選ぶ", () => {
    const total = ([0, 1, 2] as const).map((level) => {
      let sum = 0;
      for (let i = 0; i < 40; i++) {
        const v = autoVillage(seededRandom(i + 500));
        sum += brokenPercent(tryAttack(v, cpuArmy(seenVillage(v), i, level)).side);
      }
      return sum / 40;
    });
    expect(total[1]).toBeGreaterThan(total[0]);
    // 罠がないつもりで選ぶと、「強い」と「ふつう」の差がほとんどなくなる
    expect(total[2]).toBeGreaterThan(total[1] + 5);
    for (const level of [0, 1, 2] as const) expect(villageError(cpuVillage(3, level))).toBeNull();
  });

  test("サーバーでは、CPU は人の操作1つにつき1手までで、時計は人のスマホだけが進める", async () => {
    let stored: HubState | undefined;
    let seed = 50;
    const hub = new GameHub({ online: () => [0], send: () => {}, load: async () => stored, save: async (s) => void (stored = JSON.parse(JSON.stringify(s))), newSeed: () => seed++ });
    await hub.join(0);
    await hub.message(0, { t: "lobby", lobby: { gameId: "village", options: {}, hostSeat: "random" } });
    await hub.message(0, { t: "start" });
    const log = () => stored!.match!.session.log.map((e) => (e.kind === "action" ? (e.action as VillageAction) : null));
    const id = stored!.match!.id;
    const send = (action: VillageAction) => hub.message(0, { t: "act", id, step: log().length, action });
    expect(log()).toHaveLength(1);
    await send({ type: "village", village: autoVillage(seededRandom(1)), done: true });
    await send({ type: "army", army: only(BARBARIAN), done: true });
    for (let t = 10; t <= 200; t += 10) await send({ type: "tick", at: t });
    const ats = log().flatMap((a) => (a?.type === "tick" ? [a.at] : []));
    expect(ats).toEqual(Array.from({ length: 20 }, (_, i) => (i + 1) * 10));
    expect(log().filter((a) => a?.type === "drop").length).toBeGreaterThan(3);
  });
});

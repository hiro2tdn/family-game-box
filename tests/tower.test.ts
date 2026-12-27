import { describe, expect, test } from "vitest";
import {
  advance, COLS, damageOf, ENEMIES, FIRST_WAVE, goodCells, INCOME_TICKS, isOut, isOver, LEAD_MAX, LIVES, PATHS, pathLength, placeAt, ROWS, rules,
  sellPrice, START_COINS, START_INCOME, TIME_LIMIT, TOWERS, upgradeCost, waveOf, type TowerAction, type TowerState,
} from "../src/games/tower/rules";
import { GameHub, type HubState } from "../src/worker/hub";
import type { ServerMessage } from "../src/platform/online/sync";

const start = (players = 2, seed = 3) => rules.createInitialState({}, seed, players, []);
const act = (s: TowerState, a: TowerAction, player = 0): TowerState => {
  const r = rules.applyAction(s, a, player);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};
/** 席0の陣地だけ書きかえる */
const withField = (s: TowerState, f: Partial<TowerState["fields"][number]>, p = 0): TowerState => ({ ...s, fields: s.fields.map((x, i) => (i === p ? { ...x, ...f } : x)) });

test("道はどれも同じ長さで、上の端から始まり、となりのマスへ続き、同じマスを2回通らない", () => {
  expect(new Set(PATHS.map((_, m) => pathLength(m))).size).toBe(1);
  for (const [m, path] of PATHS.entries()) {
    expect(path[0]).toBeLessThan(COLS);
    expect(new Set(path).size).toBe(path.length);
    for (let i = 1; i < path.length; i++) {
      const dx = Math.abs((path[i] % COLS) - (path[i - 1] % COLS));
      const dy = Math.abs(Math.floor(path[i] / COLS) - Math.floor(path[i - 1] / COLS));
      expect(dx + dy).toBe(1);
    }
    const end = path[path.length - 1];
    expect(placeAt(m, pathLength(m))).toEqual({ x: (end % COLS) * 100, y: Math.floor(end / COLS) * 100 });
  }
});

test("何回に分けて進めても、同じ状態になる（画面が先を見せるのと、サーバーの計算が合う）", () => {
  let s = start();
  for (const c of goodCells(s.map).slice(0, 3)) s = act(s, { type: "build", at: s.tick, cell: c, kind: 0 });
  s = act(s, { type: "send", at: s.tick, kind: 0 });
  const once = advance(s, 700);
  let steps = s;
  for (let t = 1; t <= 700; t += 3) steps = advance(steps, t);
  steps = advance(steps, 700);
  expect(steps).toEqual(once);
  expect(once.tick).toBe(700);
});

test("操作についた時刻まで進む。一度に進むのは LEAD_MAX までで、時間は戻らない", () => {
  let s = act(start(), { type: "tick", at: 12 });
  expect(s.tick).toBe(12);
  s = act(s, { type: "tick", at: 100000 });
  expect(s.tick).toBe(12 + LEAD_MAX);
  expect(rules.applyAction(s, { type: "tick", at: 5 }, 0).ok).toBe(false);
  // 遅れて届いた操作は、今の時刻でする
  const b = act(s, { type: "build", at: 5, cell: goodCells(s.map)[0], kind: 0 });
  expect(b.tick).toBe(s.tick);
  expect(b.fields[0].towers).toHaveLength(1);
  for (const at of [NaN, Infinity, 1.5, "3", null]) expect(rules.applyAction(s, { type: "tick", at } as unknown as TowerAction, 0).ok).toBe(false);
});

test("塔：道や塔のあるマス、盤の外には建てられず、コインが足りないと建てられない", () => {
  const s = start();
  const cell = goodCells(s.map)[0];
  const tryBuild = (st: TowerState, c: number, kind = 0) => rules.applyAction(st, { type: "build", at: 0, cell: c, kind }, 0).ok;
  expect(tryBuild(s, PATHS[s.map][4])).toBe(false);
  for (const c of [-1, COLS * ROWS, 1.5]) expect(tryBuild(s, c)).toBe(false);
  expect(tryBuild(s, cell, 9)).toBe(false);
  expect(tryBuild(withField(s, { coins: TOWERS[0].cost - 1 }), cell)).toBe(false);
  const b = act(s, { type: "build", at: 0, cell, kind: 0 });
  expect(b.fields[0].coins).toBe(START_COINS - TOWERS[0].cost);
  expect(b.fields[1].towers).toHaveLength(0);
  expect(tryBuild(b, cell)).toBe(false);
});

test("塔を強くすると攻撃が上がり、2回まで。売ると使ったコインの7割が戻る", () => {
  let s = withField(start(), { coins: 1000 });
  const cell = goodCells(s.map)[0];
  s = act(s, { type: "build", at: 0, cell, kind: 0 });
  const first = upgradeCost(s.fields[0].towers[0])!;
  s = act(s, { type: "upgrade", at: 0, cell });
  const second = upgradeCost(s.fields[0].towers[0])!;
  s = act(s, { type: "upgrade", at: 0, cell });
  expect(damageOf(0, 2)).toBeGreaterThan(damageOf(0, 1));
  expect(rules.applyAction(s, { type: "upgrade", at: 0, cell }, 0).ok).toBe(false);
  const spent = TOWERS[0].cost + first + second;
  expect(s.fields[0].coins).toBe(1000 - spent);
  expect(sellPrice(s.fields[0].towers[0])).toBe(Math.floor(spent * 0.7));
  s = act(s, { type: "sell", at: 0, cell });
  expect(s.fields[0].towers).toHaveLength(0);
  expect(s.fields[0].coins).toBe(1000 - spent + Math.floor(spent * 0.7));
});

test("敵を送ると、アウトでないほかの人全員に届き、自分の収入が増える。続けては送れない", () => {
  let s = withField(start(4), { outAt: 0, lives: 0 }, 2);
  s = act(s, { type: "send", at: 0, kind: 0 });
  expect(s.fields.map((f) => f.queue.length)).toEqual([0, ENEMIES[0].count, 0, ENEMIES[0].count]);
  expect(s.fields[1].queue[0].from).toBe(0);
  expect(s.fields[0].income).toBe(START_INCOME + ENEMIES[0].income);
  expect(rules.applyAction(s, { type: "send", at: 0, kind: 0 }, 0).ok).toBe(false);
  expect(rules.applyAction(s, { type: "send", at: ENEMIES[0].wait, kind: 0 }, 0).ok).toBe(true);
});

test("収入は5秒ごと。塔がなければ敵が城に着いてハートが減る", () => {
  const s = start();
  expect(advance(s, INCOME_TICKS - 1).fields[0].coins).toBe(START_COINS);
  expect(advance(s, INCOME_TICKS).fields[0].coins).toBe(START_COINS + START_INCOME);
  const arrive = FIRST_WAVE + Math.ceil((pathLength(s.map) + 50) / ENEMIES[0].speed);
  expect(advance(s, arrive - 2).fields[0].lives).toBe(LIVES);
  expect(advance(s, arrive + 40).fields[0].lives).toBe(LIVES - waveOf(1).length);
});

test("氷の塔に当たった敵は遅くなり、弓の塔は敵を倒してコインをもらう", () => {
  const s = start();
  const cell = goodCells(s.map)[0];
  const ice = act(s, { type: "build", at: 0, cell, kind: 2 });
  let slowed = false;
  for (let t = FIRST_WAVE; t < 400; t += 5) slowed ||= advance(ice, t).fields[0].enemies.some((e) => e.slow > t);
  expect(slowed).toBe(true);
  let bow = withField(s, { coins: 1000 });
  for (const c of goodCells(s.map).slice(0, 5)) bow = act(bow, { type: "build", at: 0, cell: c, kind: 0 });
  const after = advance(bow, 240);
  expect(after.fields[0].lives).toBe(LIVES);
  expect(after.fields[0].coins).toBeGreaterThan(1000 - 5 * TOWERS[0].cost + 4 * START_INCOME);
});

test("ハートがなくなるとアウトで、残り1人になったらその人の勝ち。アウトの人は操作できない", () => {
  const s = advance(withField(start(3), { lives: 1 }), 400);
  expect(isOut(s.fields[0])).toBe(true);
  expect(isOver(s)).toBe(false);
  expect(rules.getActors!(s)).toEqual([1, 2]);
  expect(rules.applyAction(s, { type: "tick", at: 500 }, 0).ok).toBe(false);
  const end = advance(withField(s, { lives: 1 }, 1), 900);
  expect(rules.getResult(end)?.winner).toBe(2);
  // 勝負がついたところで時間が止まる
  expect(end.tick).toBeLessThan(900);
});

test("8分たつと終わり、残りのハートが多い人の勝ち", () => {
  let s: TowerState = { ...start(), tick: TIME_LIMIT - 1 };
  s = advance(withField(s, { lives: 5 }), TIME_LIMIT + 10);
  expect(s.tick).toBe(TIME_LIMIT);
  expect(rules.getResult(s)?.winner).toBe(1);
});

describe("部屋のサーバー", () => {
  test("画面の確認用の CPU は、人の操作1つにつき1手ずつだけ動く（CPU だけで終わりまで進まない）", async () => {
    let stored: HubState | undefined;
    const got: ServerMessage[] = [];
    let seed = 50;
    const hub = new GameHub(
      { online: () => [0], send: (_to, m) => got.push(m), load: async () => stored, save: async (s) => void (stored = JSON.parse(JSON.stringify(s))), newSeed: () => seed++ },
      true,
    );
    await hub.join(0);
    await hub.message(0, { t: "lobby", lobby: { gameId: "tower", options: {}, hostSeat: "random", cpus: 3 } });
    await hub.message(0, { t: "start" });
    expect(stored!.match!.session.log).toHaveLength(3);
    const id = stored!.match!.id;
    await hub.message(0, { t: "act", id, step: 3, action: { type: "tick", at: 25 } });
    expect(stored!.match!.session.log).toHaveLength(7);
  });
});

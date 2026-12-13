/** 花札こいこい：役の点・札の取り方・あがりとこいこい */
import { expect, test } from "vitest";
import { FUDA, matchesOf, pointsOf, rules, yakuOf, type KoiState } from "../src/games/koikoi/rules";

const idOf = (month: number, pred: (f: (typeof FUDA)[number]) => boolean) => FUDA.findIndex((f) => f.month === month && pred(f));
const light = (m: number) => idOf(m, (f) => f.kind === "hikari");

test("札は48枚、12か月×4枚。光5・タネ9・短冊10・カス24", () => {
  expect(FUDA).toHaveLength(48);
  for (let m = 1; m <= 12; m++) expect(FUDA.filter((f) => f.month === m)).toHaveLength(4);
  const n = (k: string) => FUDA.filter((f) => f.kind === k).length;
  expect([n("hikari"), n("tane"), n("tan"), n("kasu")]).toEqual([5, 9, 10, 24]);
});

test("役：三光・雨四光・猪鹿蝶・赤短・カス", () => {
  expect(yakuOf([light(1), light(3), light(8)]).map((y) => y.name)).toEqual(["三光"]);
  expect(yakuOf([light(1), light(3), light(11)])).toEqual([]);
  expect(yakuOf([light(1), light(3), light(8), light(11)])[0]).toEqual({ name: "雨四光", points: 7 });
  const ids = (tag: string) => FUDA.findIndex((f) => f.tag === tag);
  expect(pointsOf([ids("ino"), ids("shika"), ids("cho")])).toBe(5);
  const aka = FUDA.flatMap((f, i) => (f.ribbon === "aka" ? [i] : []));
  expect(yakuOf(aka).map((y) => y.name)).toEqual(["赤短"]);
  const kasu = FUDA.flatMap((f, i) => (f.kind === "kasu" ? [i] : [])).slice(0, 11);
  expect(yakuOf(kasu)).toEqual([{ name: "カス", points: 2 }]);
  expect(yakuOf([light(3), FUDA.findIndex((f) => f.tag === "sake")]).map((y) => y.name)).toEqual(["花見で一杯"]);
});

function fixed(): KoiState {
  const s = rules.createInitialState({}, 7, 2, ["", ""]);
  // 場：松の光と松のカス1枚・桜のカス2枚。手札：松の短冊・桜の光
  const pineKasu = FUDA.findIndex((f) => f.month === 1 && f.kind === "kasu");
  const sakuraKasu = FUDA.flatMap((f, i) => (f.month === 3 && f.kind === "kasu" ? [i] : []));
  const used = [light(1), pineKasu, ...sakuraKasu, idOf(1, (f) => f.kind === "tan"), light(3)];
  const rest = FUDA.map((_, i) => i).filter((i) => !used.includes(i) && FUDA[i].month >= 4);
  return { ...s, turn: 0, field: [light(1), pineKasu, ...sakuraKasu], hands: [[idOf(1, (f) => f.kind === "tan"), light(3)], [rest[0]]], deck: rest.slice(1), taken: [[], []] };
}

test("同じ月が2枚あるときは取る札を選べる。選んだ札とめくった札の処理", () => {
  const s = fixed();
  expect(matchesOf(s.field, light(3))).toHaveLength(2);
  const r = rules.applyAction(s, { type: "play", card: light(3), take: s.field[2] }, 0);
  if (!r.ok) throw new Error(r.reason);
  expect(r.state.taken[0]).toEqual(expect.arrayContaining([light(3), s.field[2]]));
  expect(r.state.field).toContain(s.field[3]);
  expect(rules.applyAction(s, { type: "play", card: light(3), take: light(1) }, 0).ok).toBe(false);
  expect(rules.applyAction(s, { type: "play", card: light(3) }, 1).ok).toBe(false);
});

test("役ができたら、あがり／こいこいを選ぶ。こいこい返しは2倍", () => {
  const base = fixed();
  // 席0はもう三光の手前（光2枚）を持っている
  let s: KoiState = { ...base, taken: [[light(8), light(12)], []] };
  const r = rules.applyAction(s, { type: "play", card: idOf(1, (f) => f.kind === "tan"), take: light(1) }, 0);
  if (!r.ok) throw new Error(r.reason);
  expect(r.state.taken[0]).toContain(light(1));
  expect(r.state.deciding).toBe(true);
  expect(rules.applyAction(r.state, { type: "play", card: light(3) }, 0).ok).toBe(false);
  const k = rules.applyAction(r.state, { type: "koi" }, 0);
  if (!k.ok) throw new Error(k.reason);
  expect(k.state.turn).toBe(1);
  expect(k.state.koi[0]).toBe(1);
  // 相手があがると2倍
  s = { ...k.state, deciding: true, turn: 1, taken: [k.state.taken[0], FUDA.flatMap((f, i) => (f.ribbon === "ao" ? [i] : []))] };
  const st = rules.applyAction(s, { type: "stop" }, 1);
  if (!st.ok) throw new Error(st.reason);
  expect(st.state.ended).toMatchObject({ winner: 1, points: 10, doubled: true });
  expect(st.state.scores[1]).toBe(10);
  // ふたりとも「次へ」で次の回
  const n1 = rules.applyAction(st.state, { type: "next" }, 0);
  if (!n1.ok) throw new Error(n1.reason);
  expect(n1.state.ended).not.toBeNull();
  const n2 = rules.applyAction(n1.state, { type: "next" }, 1);
  if (!n2.ok) throw new Error(n2.reason);
  expect(n2.state.round).toBe(1);
  expect(n2.state.hands.map((h) => h.length)).toEqual([8, 8]);
  expect(n2.state.turn).toBe(1 - st.state.dealer);
});

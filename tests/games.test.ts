/**
 * すべてのゲームのルールを、CPU どうしで最後まで遊んで確かめる（新しいゲームも自動で入る）。
 * src/games/<id>/rules.ts の rules を読み、席の数・シードを変えて：
 * - CPU の手がいつも通る（ルールに合う）こと
 * - 決まった手数のうちに終わり、結果が出ること
 * - 同じシードなら同じ結果になること（決定的）
 * - おかしな操作は弾くこと
 */
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "vitest";
import { mixSeed } from "../src/platform/random";
import { CPU_LEVELS, type CpuLevel, type GameRules } from "../src/platform/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = GameRules<any, any, any>;
const dir = join(import.meta.dirname, "../src/games");
const MAX_STEPS = 6000;

function play(g: R, players: number, seed: number, level: CpuLevel = 1, maxSteps = MAX_STEPS) {
  let s = g.createInitialState(g.defaultOptions, seed, players, []);
  const actions: unknown[] = [];
  for (let step = 0; step < maxSteps; step++) {
    const result = g.getResult(s);
    if (result) return { result, state: s, steps: step, actions };
    const actors = g.getActors ? g.getActors(s) : [g.getTurn(s)];
    if (actors.length === 0 || actors[0] < 0) throw new Error(`${g.id}: 結果が出ていないのに操作できる人がいない`);
    const p = actors[step % actors.length];
    const a = g.cpuAction!(s, p, mixSeed(seed, step), level);
    actions.push(a);
    const r = g.applyAction(s, a, p);
    if (!r.ok) throw new Error(`${g.id}: CPU の手が弾かれた（${r.reason}） ${JSON.stringify(a)}`);
    s = r.state;
  }
  if (maxSteps < MAX_STEPS) return { result: null, state: s, steps: maxSteps, actions };
  throw new Error(`${g.id}: ${MAX_STEPS}手で終わらない`);
}

const ids = readdirSync(dir).filter((id) => existsSync(join(dir, id, "rules.ts")));
for (const id of ids) {
  const mod = await import(pathToFileURL(join(dir, id, "rules.ts")).href);
  const g: R = mod.rules;
  test(`${id}: rules の id がフォルダ名と同じ`, () => {
    if (g.id !== id) throw new Error(`${g.id} != ${id}`);
    if (!g.cpuAction) throw new Error("cpuAction がない");
    if (!g.howToPlay?.length) throw new Error("遊び方がない");
  });
  test(`${id}: 説明文に人数を書かない（ゲーム選択の人数の表示とずれないように。人数は playersNote で出す）`, () => {
    if (/[0-9０-９一二三四]\s*(〜\s*[0-9０-９]\s*)?人(。|）|\)|用|で遊|まで)|CPU/.test(g.description))
      throw new Error(`説明文に人数や CPU のことが書いてある：${g.description}`);
  });
  test(`${id}: CPU が入るのは2人用のゲームだけ。ほかのゲームは部屋にいる人だけで遊ぶ（2人で成り立たないゲームは3人から）`, () => {
    if (g.category === "duo") {
      if (g.seats !== 2) throw new Error("2人用のゲームは seats: 2");
    } else {
      if (g.seats !== undefined) throw new Error("2人用でないゲームに seats（CPU の入る席）がある");
      if (g.minPlayers < 2) throw new Error(`一人では遊べないので minPlayers は2以上：${g.minPlayers}`);
    }
  });
  if (g.category === "duo") {
    for (const level of CPU_LEVELS) {
      // 強い CPU どうしだと最後まで長くかかるゲームがあるので、最初の手だけ（どの強さの手もルールに合い、決定的か）。
      // 同じ手になるかは、重い計算を2回しないよう最初の10手で比べる
      test(`${id}: 強さ${level}の CPU の手がルールに合う`, () => {
        const a = play(g, 2, 5, level, 40);
        const b = play(g, 2, 5, level, 10);
        if (JSON.stringify(a.actions.slice(0, 10)) !== JSON.stringify(b.actions)) throw new Error("同じシードで手が違う");
      });
    }
  }
  // 席の数が決まっているゲームはその数、決まっていないゲームは遊べる人数
  const range =
    typeof g.seats === "object" ? g.seats : typeof g.seats === "number" ? { min: g.seats, max: g.seats } : { min: g.minPlayers, max: g.maxPlayers };
  for (let n = range.min; n <= range.max; n++) {
    test(`${id}: ${n}人の CPU どうしで最後まで遊べる`, () => {
      for (const seed of [1, 42, 20261205]) {
        const a = play(g, n, seed);
        // 同じシードで同じ結果になるか（決定的か）は、最初のシードだけ2回遊んで比べる（全部2回だと重い）
        if (seed === 1) {
          const b = play(g, n, seed);
          if (JSON.stringify(a.result) !== JSON.stringify(b.result) || a.steps !== b.steps) throw new Error("同じシードで結果が違う");
        }
        const r = a.result!;
        const winners = r.winners ?? (r.winner === null ? [] : [r.winner]);
        if (winners.some((w) => !(w >= 0 && w < n))) throw new Error(`勝った席がおかしい ${JSON.stringify(r)}`);
      }
    });
  }
  test(`${id}: おかしな操作は弾く`, () => {
    const s = g.createInitialState(g.defaultOptions, 7, range.min, []);
    for (const junk of [null, {}, { type: "zzz" }, { type: "score" }]) {
      let r;
      try {
        r = g.applyAction(s, junk, 0);
      } catch {
        throw new Error(`${JSON.stringify(junk)} で止まった`);
      }
      if (r.ok && JSON.stringify(junk) !== "{}") {
        // 何もしない操作が通るゲームはないはず
        throw new Error(`${JSON.stringify(junk)} が通った`);
      }
    }
  });
}

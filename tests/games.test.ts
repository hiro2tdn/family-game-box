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
import type { GameRules } from "../src/platform/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = GameRules<any, any, any>;
const dir = join(import.meta.dirname, "../src/games");
const MAX_STEPS = 6000;

function play(g: R, players: number, seed: number) {
  let s = g.createInitialState(g.defaultOptions, seed, players, []);
  for (let step = 0; step < MAX_STEPS; step++) {
    const result = g.getResult(s);
    if (result) return { result, state: s, steps: step };
    const actors = g.getActors ? g.getActors(s) : [g.getTurn(s)];
    if (actors.length === 0 || actors[0] < 0) throw new Error(`${g.id}: 結果が出ていないのに操作できる人がいない`);
    const p = actors[step % actors.length];
    const a = g.cpuAction!(s, p, mixSeed(seed, step));
    const r = g.applyAction(s, a, p);
    if (!r.ok) throw new Error(`${g.id}: CPU の手が弾かれた（${r.reason}） ${JSON.stringify(a)}`);
    s = r.state;
  }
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
  // 席の数を選べるゲームはその範囲、決まっているゲームはその数、決まっていないゲームは遊べる人数
  const range =
    typeof g.seats === "object" ? g.seats : typeof g.seats === "number" ? { min: g.seats, max: g.seats } : { min: g.minPlayers, max: g.maxPlayers };
  for (let n = range.min; n <= range.max; n++) {
    test(`${id}: ${n}人の CPU どうしで最後まで遊べる`, () => {
      for (const seed of [1, 42, 20261205]) {
        const a = play(g, n, seed);
        const b = play(g, n, seed);
        if (JSON.stringify(a.result) !== JSON.stringify(b.result) || a.steps !== b.steps) throw new Error("同じシードで結果がちがう");
        const r = a.result;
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

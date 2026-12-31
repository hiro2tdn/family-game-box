/**
 * すべてのゲームのルールを、CPU どうしで最後まで遊んで確かめる（新しいゲームも自動で入る）。
 * 時間がかかるので、games-1.test.ts と games-2.test.ts がゲームを1つおきに受け持ち、並べて動かす。
 * src/games/<id>/rules.ts の rules を読み、席の数・シードを変えて：
 * - CPU の手がいつも通る（ルールに合う）こと
 * - 決まった手数のうちに終わり、結果が出ること
 * - 同じシードなら同じ結果になること（決定的）
 * - おかしな操作は弾くこと。番でない人の操作も弾くこと
 * - 操作で元の状態を書き換えないこと
 * - 操作の記録から同じ状態・結果を作り直せること
 * - 状態（と、席ごとの見え方 view）が JSON で送っても変わらないこと（部屋のサーバーは JSON でスマホに送る）
 * - 状態に乱数の種（seed）があれば、ゲームの途中の見え方では隠すこと。view で元の状態を書き換えないこと
 */
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "vitest";
import { HIDDEN } from "../src/platform/kit/hide";
import { mixSeed } from "../src/platform/random";
import { replay, type LogEntry } from "../src/platform/session";
import { CPU_LEVELS, type CpuLevel, type GameRules } from "../src/platform/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = GameRules<any, any, any>;
const dir = join(import.meta.dirname, "../src/games");
const MAX_STEPS = 6000;
/** 一人でも（CPU なしで）遊べるゲーム */
const SOLO = ["pi"];

/**
 * JSON で送ると変わってしまう値の場所（なければ null）。undefined（配列の中は null に、オブジェクトの中は消える）、
 * NaN・Infinity（null になる）、ふつうのオブジェクトでないもの（Map・Set・Date・関数など）
 */
function jsonUnsafe(v: unknown, path = "state"): string | null {
  if (v === null || typeof v === "string" || typeof v === "boolean") return null;
  if (typeof v === "number") return Number.isFinite(v) ? null : `${path} が ${v}`;
  if (v === undefined) return `${path} が undefined`;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const bad = jsonUnsafe(v[i], `${path}[${i}]`);
      if (bad) return bad;
    }
    return null;
  }
  if (typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    for (const [k, x] of Object.entries(v)) {
      const bad = jsonUnsafe(x, `${path}.${k}`);
      if (bad) return bad;
    }
    return null;
  }
  return `${path} が ${typeof v === "object" ? (v as object).constructor?.name : typeof v}`;
}

/** ゲームの途中の見え方：乱数の種は隠す（この先の問題・カード・サイコロの目がわかってしまう）。元の状態は書き換えない */
function checkView(g: R, s: unknown, players: number) {
  const hasSeed = typeof s === "object" && s !== null && "seed" in s;
  if (!g.view) {
    if (hasSeed) throw new Error(`${g.id}: 状態に seed があるのに view がない（seed を隠す）`);
    return;
  }
  const before = JSON.stringify(s);
  for (let p = 0; p < players; p++) {
    const v = g.view(s, p);
    if (hasSeed && v.seed !== HIDDEN) throw new Error(`${g.id}: 席${p}の見え方に seed が残っている`);
  }
  if (JSON.stringify(s) !== before) throw new Error(`${g.id}: view で元の状態が書き換わった`);
}

function play(g: R, players: number, seed: number, level: CpuLevel = 1, maxSteps = MAX_STEPS) {
  let s = g.createInitialState(g.defaultOptions, seed, players, []);
  const actions: unknown[] = [];
  const log: LogEntry[] = [];
  for (let step = 0; step < maxSteps; step++) {
    const unsafe = jsonUnsafe(s) ?? (g.view ? Array.from({ length: players }, (_, p) => jsonUnsafe(g.view!(s, p), `view(${p})`)).find((x) => x) : null);
    if (unsafe) throw new Error(`${g.id}: JSON で送れない値がある（${unsafe}）`);
    const result = g.getResult(s);
    if (!result) checkView(g, s, players);
    if (result) return { result, state: s, steps: step, actions, log };
    const actors = g.getActors ? g.getActors(s) : [g.getTurn(s)];
    if (actors.length === 0 || actors[0] < 0) throw new Error(`${g.id}: 結果が出ていないのに操作できる人がいない`);
    const p = actors[step % actors.length];
    const a = g.cpuAction!(s, p, mixSeed(seed, step), level);
    actions.push(a);
    log.push({ kind: "action", player: p, action: a });
    const before = JSON.stringify(s);
    // 番でない人が同じ操作を送っても弾く（オンラインでは、番でない人の操作が届くことがある）
    for (let q = 0; q < players; q++) {
      if (actors.includes(q)) continue;
      if (g.applyAction(s, a, q).ok) throw new Error(`${g.id}: 番でない席${q}の操作が通った ${JSON.stringify(a)}`);
    }
    const r = g.applyAction(s, a, p);
    if (!r.ok) throw new Error(`${g.id}: CPU の手が弾かれた（${r.reason}） ${JSON.stringify(a)}`);
    // 元の状態は書き換えない（同期と、履歴からの作り直しの前提）
    if (JSON.stringify(s) !== before) throw new Error(`${g.id}: 操作で元の状態が書き換わった ${JSON.stringify(a)}`);
    s = r.state;
  }
  if (maxSteps < MAX_STEPS) return { result: null, state: s, steps: maxSteps, actions, log };
  throw new Error(`${g.id}: ${MAX_STEPS}手で終わらない`);
}

const ids = readdirSync(dir).filter((id) => existsSync(join(dir, id, "rules.ts"))).sort();

/** part 番目（0 から。parts 個に分けたうちの）が受け持つゲームのテストを作る */
export async function testGames(part: number, parts: number) {
  for (const id of ids.filter((_, i) => i % parts === part)) {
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
      if (g.seats !== undefined) {
        if (g.seats !== 2) throw new Error("CPU の入る席（seats）があるのは2人用のゲームだけ（seats: 2）");
      } else if (g.minPlayers < 2 && !SOLO.includes(id)) {
        throw new Error(`一人でも遊べるゲーム（SOLO）のほかは minPlayers は2以上：${g.minPlayers}`);
      }
    });
    if (g.seats === 2) {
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
          // 操作の記録から同じ状態・同じ結果を作り直せる（つなぎ直したときに使う）
          const again = replay(g, { gameId: id, options: g.defaultOptions, seed, players: n, log: a.log });
          if (again.error) throw new Error(`記録から作り直せない（${again.error}）`);
          if (JSON.stringify(again.state) !== JSON.stringify(a.state) || JSON.stringify(again.result) !== JSON.stringify(a.result))
            throw new Error("記録から作り直すと状態が違う");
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
}

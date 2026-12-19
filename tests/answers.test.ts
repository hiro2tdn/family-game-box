/**
 * 「答え」を隠すゲームの見え方（ルールの view）。CPU どうしで遊びながら、手ごとに全部の席の見え方を確かめる。
 * 勝負がつくまで、その席が知ってはいけないもの（言葉・船・駒の種類・選んだ子・おばけ・お題・読む順・ドロボウの場所、
 * 早押しのほかの人の答えと時間）が届かないこと
 */
import { expect, test } from "vitest";
import { rules as battleship, type ShipsState } from "../src/games/battleship/rules";
import { phaseOf as fakePhase, rules as fakeartist, type FakeState } from "../src/games/fakeartist/rules";
import { rules as gunjin, type GunjinState } from "../src/games/gunjin/rules";
import { rules as hangman, UNKNOWN, type HangmanState } from "../src/games/hangman/rules";
import { rules as karuta, type KarutaState } from "../src/games/karuta/rules";
import { rules as mines, type MinesState } from "../src/games/mines/rules";
import { rules as thief, type ThiefState } from "../src/games/thief/rules";
import { rules as whoisit, type WhoState } from "../src/games/whoisit/rules";
import { phaseOf as wolfPhase, rules as wordwolf, wordOf, type WolfState } from "../src/games/wordwolf/rules";
import { HIDDEN } from "../src/platform/kit/hide";
import type { RaceState } from "../src/platform/kit/race";
import { findRules } from "../src/platform/rules";
import { mixSeed } from "../src/platform/random";
import type { GameRules } from "../src/platform/types";

/** CPU どうしで最後まで遊び、勝負がつくまでの手ごとに、全部の席の見え方を check に渡す */
function playAndCheck<S>(g: GameRules<S, unknown, never>, players: number, check: (s: S, v: S, seat: number) => void) {
  for (const seed of [1, 42, 20261219]) {
    let s = g.createInitialState({} as never, seed, players, []);
    let step = 0;
    for (; step < 500 && !g.getResult(s); step++) {
      for (let seat = 0; seat < players; seat++) check(s, g.view!(s, seat), seat);
      const actors = g.getActors ? g.getActors(s) : [g.getTurn(s)];
      const p = actors[step % actors.length];
      const r = g.applyAction(s, g.cpuAction!(s, p, mixSeed(seed, step), 1), p);
      if (!r.ok) throw new Error(r.reason);
      s = r.state;
    }
    expect(g.getResult(s), `seed ${seed}: 勝負がつく`).not.toBeNull();
  }
}
const asRules = <S>(g: unknown) => g as GameRules<S, unknown, never>;

test("言葉当て：まだ開いていない文字と、この先の言葉は隠す", () => {
  playAndCheck(asRules<HangmanState>(hangman), 3, (s, v) => {
    s.words.forEach((w, i) => {
      const seen = v.words[i].word;
      if (i < s.index) expect(seen).toBe(w.word);
      else expect([...seen].every((c, k) => (i === s.index && s.opened.includes(w.word[k]) ? c === w.word[k] : c === UNKNOWN))).toBe(true);
    });
    v.pools.forEach((p, i) => i > s.index && expect(p.every((c) => c === UNKNOWN)).toBe(true));
  });
});

test("船探し：ほかの人の海の、うたれていないマスは隠す（残りのマスと、しずんだ船は同じ）", () => {
  playAndCheck(asRules<ShipsState>(battleship), 3, (s, v, seat) => {
    v.seas.forEach((sea, p) => {
      if (!sea || p === seat) return expect(sea).toEqual(s.seas[p]);
      sea.forEach((k, i) => expect(k).toBe(s.shots[p][i] >= 0 ? s.seas[p]![i] : HIDDEN));
    });
  });
});

test("軍人将棋：相手の駒の種類と、ぶつかった相手の駒は隠す", () => {
  playAndCheck(asRules<GunjinState>(gunjin), 2, (s, v, seat) => {
    v.cells.forEach((p, i) => expect(p?.kind).toBe(p && p.seat !== seat ? HIDDEN : s.cells[i]?.kind));
    if (s.last?.battle) {
      expect(v.last!.att).toBe(s.last.seat === seat ? s.last.att : HIDDEN);
      expect(v.last!.def).toBe(s.last.seat === seat ? HIDDEN : s.last.def);
    }
  });
});

test("だれでしょう？：相手が選んだ子は隠す", () => {
  playAndCheck(asRules<WhoState>(whoisit), 2, (s, v, seat) => {
    v.secrets.forEach((x, p) => expect(x).toBe(p === seat || s.secrets[p] === null ? s.secrets[p] : HIDDEN));
  });
});

test("おばけ探し：空いていないマスのおばけと数字は隠す", () => {
  playAndCheck(asRules<MinesState>(mines), 3, (s, v) => {
    s.open.forEach((o, i) => {
      expect(v.mines[i]).toBe(o >= 0 && s.mines[i]);
      expect(v.nums[i]).toBe(o >= 0 ? s.nums[i] : HIDDEN);
    });
  });
});

test("ことばの人狼：自分のお題だけ見える。人狼はつかまるまでだれにもわからない", () => {
  playAndCheck(asRules<WolfState>(wordwolf), 4, (s, v, seat) => {
    const phase = wolfPhase(s);
    if (phase === "talk") {
      expect([v.word, v.wolfWord, v.wolf]).toEqual([wordOf(s, seat), "", HIDDEN]);
      expect(v.choices.every((w) => w === "")).toBe(true);
    } else if (seat === s.wolf) {
      expect(v.word).toBe("");
    } else {
      expect([v.word, v.wolfWord]).toEqual([s.word, ""]);
      expect(v.choices.every((w) => w === "")).toBe(true);
    }
  });
});

test("にせものアーティスト：にせものにはお題を、ほかの人にはにせものを隠す", () => {
  playAndCheck(asRules<FakeState>(fakeartist), 4, (s, v, seat) => {
    const phase = fakePhase(s);
    if (seat === s.fake) expect(v.word).toBe("");
    else {
      expect(v.word).toBe(s.word);
      expect(v.fake).toBe(phase === "guess" ? s.fake : HIDDEN);
    }
    if (!(seat === s.fake && phase === "guess")) expect(v.choices.every((w) => w === "")).toBe(true);
  });
});

test("絵合わせかるた：この先に読む札は隠す", () => {
  playAndCheck(asRules<KarutaState>(karuta), 3, (s, v) => {
    v.order.forEach((c, i) => expect(c).toBe(i <= s.read ? s.order[i] : HIDDEN));
  });
});

test("ドロボウを探せ：けいさつには、ドロボウの場所とうごいた先を隠す", () => {
  playAndCheck(asRules<ThiefState>(thief), 3, (s, v, seat) => {
    if (seat === s.thief) return expect(v).toEqual(s);
    expect(v.pos[s.thief]).toBe(HIDDEN);
    if (s.last?.seat === s.thief) expect([v.last!.from, v.last!.to]).toEqual([HIDDEN, HIDDEN]);
  });
});

test("早押し：ほかの人の答えと時間は、その回が決まるまで隠す。一番早い正しい答えの時間（best）だけ届く", () => {
  for (const id of ["stroop", "calc", "mole", "anagram"]) {
    const g = findRules(id)!;
    const judge = (g as unknown as { spec: { judge(seed: number, event: number, a: number): boolean } }).spec.judge;
    playAndCheck(asRules<RaceState>(g), 3, (s, v, seat) => {
      v.taps.forEach((t, p) => expect(t).toEqual(p === seat || !s.taps[p] ? s.taps[p] : { answer: HIDDEN, ms: HIDDEN }));
      const right = s.taps.flatMap((t) => (t && t.answer !== null && judge(s.eventSeed, s.event, t.answer) ? [t.ms] : []));
      expect(v.best).toBe(right.length ? Math.min(...right) : null);
    });
  }
});

test("絵合わせかるた：ほかの人のタッチは、その回が決まるまで隠す。一番早い正しいタッチの時間（best）だけ届く", () => {
  playAndCheck(asRules<KarutaState>(karuta), 3, (s, v, seat) => {
    v.taps.forEach((t, p) => expect(t).toEqual(p === seat || !s.taps[p] ? s.taps[p] : { card: HIDDEN, ms: HIDDEN }));
    const right = s.taps.flatMap((t) => (t && t.card === s.order[s.read] ? [t.ms] : []));
    expect(v.best).toBe(right.length ? Math.min(...right) : null);
  });
});

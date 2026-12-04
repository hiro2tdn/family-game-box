import assert from "node:assert/strict";
import {
  actorPos,
  applyAction,
  cannotPlay,
  cpuRange,
  createInitialState,
  deckFor,
  getTurn,
  holderOf,
  HUMAN_NAMES,
  needsGive,
  playableCards,
  rewindView,
  knownCards,
  POOL,
  posOfSeat,
  REQUIRED,
  targetsFor,
  visibleLog,
  winnerSeats,
} from "../src/games/mugio/engine";
import type { CardKind, MugioAction, MugioState } from "../src/games/mugio/types";
import { done, test } from "./harness";

function ok(r: ReturnType<typeof applyAction>): MugioState {
  if (!r.ok) throw new Error(`操作が拒否されました: ${r.reason}`);
  return r.state;
}

/**
 * 手札を指定してテスト用の状態を作る。hands は並び順ごとのカードの種類。
 * humans は人が座る場所（席0, 席1 の順）。CPU は残りの場所。
 */
function make(hands: CardKind[][], humans: number[], opts: Partial<MugioState> = {}): MugioState {
  const cards: CardKind[] = [];
  const players = hands.map((h, i) => ({
    name: `P${i}`,
    seat: humans.includes(i) ? humans.indexOf(i) : null,
    hand: h.map((k) => cards.push(k) - 1),
    ally: false,
  }));
  return {
    players,
    cards,
    turn: humans[0],
    turnsTaken: hands.length, // 2周目から
    pending: null,
    rng: 12345,
    log: [],
    result: null,
    memo: hands.map(() => null),
    ...opts,
  };
}
const cardOf = (s: MugioState, pos: number, kind: CardKind) => {
  const c = s.players[pos].hand.find((x) => s.cards[x] === kind);
  if (c === undefined) throw new Error(`${pos} は ${kind} を持っていません`);
  return c;
};
const kinds = (s: MugioState, pos: number) => s.players[pos].hand.map((c) => s.cards[c]).sort();
const total = (s: MugioState) => s.players.reduce((n, p) => n + p.hand.length, 0);

test("配る：人数×4枚、人は2人、決まったカードは必ず入る", () => {
  for (let cpus = 1; cpus <= 3; cpus++) {
    const s0 = createInitialState({ cpus }, 7);
    // 配った直後（CPU が動く前）の枚数は、出したカードの数を足すと人数×4
    const played = s0.log.filter((l) => l.card).length;
    assert.equal(total(s0) + played, (2 + cpus) * 4);
    assert.equal(s0.players.length, 2 + cpus);
    assert.equal(s0.players.filter((p) => p.seat !== null).length, 2);
    for (const k of ["start", "mugio", "found", "sleep"] as CardKind[]) assert.ok(s0.cards.includes(k));
  }
});

test("同じシードなら同じ状態（両端末で同じになる）", () => {
  assert.deepEqual(createInitialState({ cpus: 3 }, 99), createInitialState({ cpus: 3 }, 99));
  assert.notDeepEqual(createInitialState({ cpus: 3 }, 99), createInitialState({ cpus: 3 }, 100));
});

test("始めは、スタートを持っている人が出す（人の番まで CPU が進める）", () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = createInitialState({ cpus: 2 }, seed);
    const a = actorPos(s);
    assert.notEqual(s.players[a].seat, null, "操作するのは人");
    if (s.turnsTaken === 0) {
      // 人が最初：スタートしか出せない
      const legal = playableCards(s, a).map((c) => s.cards[c]);
      assert.deepEqual(legal, ["start"]);
    } else {
      assert.equal(s.log.find((l) => l.card)?.card, "start");
    }
  }
});

test("むぎおは最後の1枚のときだけ出せる。出したら、むぎおチームの勝ち", () => {
  let s = make([["mugio", "nap"], ["nap"], ["nap", "nap"]], [0, 1]);
  assert.match(cannotPlay(s, 0, cardOf(s, 0, "mugio"))!, /最後の1枚/);
  s.players[0].hand = [cardOf(s, 0, "mugio")];
  s = ok(applyAction(s, { type: "play", card: s.players[0].hand[0] }, 0));
  assert.equal(s.result?.how, "escaped");
  assert.deepEqual(s.result?.winners, [0]);
  assert.deepEqual(winnerSeats(s), [0]);
});

test("むぎおの味方は、むぎおと一緒に勝つ", () => {
  let s = make([["mugio"], ["nap", "nap"], ["nap", "nap"]], [0, 1]);
  s.players[1].ally = true;
  s = ok(applyAction(s, { type: "play", card: s.players[0].hand[0] }, 0));
  assert.deepEqual(s.result?.winners, [0, 1]);
  assert.deepEqual(winnerSeats(s), [0, 1]);
});

test("ずばり当てる：当たれば当てた側の勝ち（味方は負け）", () => {
  let s = make([["found", "nap"], ["mugio", "nap"], ["nap", "nap"], ["nap"]], [0, 2]);
  s.players[3].ally = true;
  s = ok(applyAction(s, { type: "play", card: cardOf(s, 0, "found"), target: 1 }, 0));
  assert.equal(s.result?.how, "caught");
  assert.deepEqual(s.result?.winners, [0, 2]);
  assert.deepEqual(winnerSeats(s), [0, 1]);
});

test("ずばり当てる：当てられガードを持っている人には効かない", () => {
  let s = make([["found", "nap"], ["mugio", "sleep"], ["nap", "nap"]], [0, 2]);
  s = ok(applyAction(s, { type: "play", card: cardOf(s, 0, "found"), target: 1 }, 0));
  assert.equal(s.result, null);
});

test("ずばり当てる・1枚くんくんは1周目は出せない（他に出せるカードがあれば）", () => {
  const s = make([["found", "nap"], ["nap"], ["nap"]], [0, 1], { turnsTaken: 1 });
  assert.match(cannotPlay(s, 0, cardOf(s, 0, "found"))!, /1周目/);
  const only = make([["found", "mugio"], ["nap"], ["nap"]], [0, 1], { turnsTaken: 1 });
  assert.equal(cannotPlay(only, 0, cardOf(only, 0, "found")), null);
});

test("指名が要るカードは、指名しないと出せない。自分は指名できない", () => {
  const s = make([["peek", "nap"], ["nap"], ["nap"]], [0, 1]);
  assert.equal(applyAction(s, { type: "play", card: cardOf(s, 0, "peek") }, 0).ok, false);
  assert.equal(applyAction(s, { type: "play", card: cardOf(s, 0, "peek"), target: 0 }, 0).ok, false);
  assert.deepEqual(targetsFor(s, 0), [1, 2]);
});

test("番でない人は出せない", () => {
  const s = make([["nap", "nap"], ["nap", "nap"], ["nap"]], [0, 1]);
  assert.equal(applyAction(s, { type: "play", card: s.players[1].hand[0] }, 1).ok, false);
});

test("1枚交換：相手が人なら、相手が選ぶまで待つ", () => {
  let s = make([["trade", "mugio", "nap"], ["sleep", "nap"], ["nap", "nap"]], [0, 1]);
  const give = cardOf(s, 0, "mugio");
  assert.equal(needsGive(s, 0, cardOf(s, 0, "trade"), 1), true);
  assert.equal(applyAction(s, { type: "play", card: cardOf(s, 0, "trade"), target: 1 }, 0).ok, false, "渡すカードが要る");
  s = ok(applyAction(s, { type: "play", card: cardOf(s, 0, "trade"), target: 1, give }, 0));
  assert.equal(s.pending?.kind, "trade");
  assert.equal(getTurn(s), 1);
  s = ok(applyAction(s, { type: "choose", card: cardOf(s, 1, "sleep") }, 1));
  assert.deepEqual(kinds(s, 0), ["nap", "sleep"]);
  assert.deepEqual(kinds(s, 1), ["mugio", "nap"]);
  assert.equal(holderOf(s), 1);
  // 交換したカードは、本人たちだけが見られる
  assert.equal(visibleLog(s, 2).some((l) => l.text.includes("もらった")), false);
  assert.equal(visibleLog(s, 0).some((l) => l.text.includes("もらった")), true);
  // 誰と誰が交換したかは全員に、何を渡して何をもらったかは本人に
  assert.deepEqual(s.log.find((l) => l.moves)?.moves, [[0, 1], [1, 0]]);
  assert.deepEqual(visibleLog(s, 0).find((l) => l.swap)?.swap, { gave: give, to: 1, got: s.players[0].hand.find((c) => s.cards[c] === "sleep"), from: 1 });
});

test("みんな次へ1枚：全員が1枚ずつ次の人に渡す", () => {
  let s = make([["pass", "mugio", "nap"], ["sleep", "nap"], ["peek"]], [0, 1]);
  s = ok(applyAction(s, { type: "play", card: cardOf(s, 0, "pass"), give: cardOf(s, 0, "mugio") }, 0));
  assert.equal(getTurn(s), 1, "席1が選ぶ番");
  s = ok(applyAction(s, { type: "choose", card: cardOf(s, 1, "sleep") }, 1));
  // 2番目（CPU）は peek しかないので peek を渡す
  assert.deepEqual(kinds(s, 0), ["nap", "peek"]);
  assert.deepEqual(kinds(s, 1), ["mugio", "nap"]);
  assert.deepEqual(kinds(s, 2), ["sleep"]);
  assert.deepEqual(s.log.find((l) => l.moves)?.moves, [[0, 1], [1, 2], [2, 0]]);
  const mine = visibleLog(s, 1).find((l) => l.swap)?.swap;
  assert.equal(mine?.to, 2);
  assert.equal(mine?.from, 0);
  assert.equal(s.cards[mine!.got!], "mugio");
});

test("前の人から1枚：全員が前の人から1枚引く（枚数は変わらない）", () => {
  let s = make([["lottery", "nap", "nap"], ["mugio", "sleep"], ["peek", "found"]], [0, 1]);
  s = ok(applyAction(s, { type: "play", card: cardOf(s, 0, "lottery") }, 0));
  assert.deepEqual(s.players.map((p) => p.hand.length), [2, 2, 2]);
  assert.equal(total(s), 6);
});

test("手札全部見る・むぎおのありかの中身は、出した人だけが見られる", () => {
  let s = make([["peek", "secret", "nap"], ["mugio", "nap"], ["nap", "nap"]], [0, 1]);
  s = ok(applyAction(s, { type: "play", card: cardOf(s, 0, "peek"), target: 1 }, 0));
  const mine = visibleLog(s, 0).map((l) => l.text).join("\n");
  const theirs = visibleLog(s, 1).map((l) => l.text).join("\n");
  assert.match(mine, /手札：/);
  assert.doesNotMatch(theirs, /手札：/);
  assert.deepEqual(visibleLog(s, 0).find((l) => l.shows)?.shows, { who: 1, cards: s.players[1].hand });
});

test("分かっているカード：見た手札・渡したカードは分かり、分からないカードを手放すと消える", () => {
  // 0:人(席0) 1:人(席1) 2:人(席2)。全員人なので CPU は動かない
  let s = make([["peek", "trade", "nap", "nap"], ["mugio", "sleep", "nap"], ["pass", "nap", "nap"]], [0, 1, 2]);
  s = ok(applyAction(s, { type: "play", card: cardOf(s, 0, "peek"), target: 1 }, 0));
  // 0 は 1 の手札を全部知っている。1・2 は何も知らない
  assert.deepEqual(knownCards(s, 0)[1], [...s.players[1].hand]);
  assert.deepEqual(knownCards(s, 1)[0], []);
  // 1 が「当てられガード」を出すと、0 の知っているカードから消える
  s = ok(applyAction(s, { type: "play", card: cardOf(s, 1, "sleep") }, 1));
  assert.deepEqual(knownCards(s, 0)[1].map((c) => s.cards[c]).sort(), ["mugio", "nap"]);
  // 2 がみんな次へ1枚：1 は分からないカードを 2 に渡すので、0 が知っていた 1 の手札は分からなくなる
  s = ok(applyAction(s, { type: "play", card: cardOf(s, 2, "pass"), give: cardOf(s, 2, "nap") }, 2));
  const trade = cardOf(s, 0, "trade");
  s = ok(applyAction(s, { type: "choose", card: trade }, 0));
  s = ok(applyAction(s, { type: "choose", card: cardOf(s, 1, "mugio") }, 1));
  // 0 が知っていた 1 の手札は分からなくなり、0 が渡した「1枚交換」だけが分かる
  assert.deepEqual(knownCards(s, 0)[1], [trade]);
  // 1 は 2 に「むぎお」を渡したので、2 がむぎおを持っていると分かる
  assert.deepEqual(knownCards(s, 1)[2].map((c) => s.cards[c]), ["mugio"]);
  // 2 は 0 に「何もなし」を渡したので、0 にあると分かる
  assert.deepEqual(knownCards(s, 2)[0].map((c) => s.cards[c]), ["nap"]);
  // 0 の手札で 2 に知られているカードは、2 が渡したもの
  assert.ok(s.players[0].hand.includes(knownCards(s, 2)[0][0]));
});

/** 人の操作をランダムに決める（テスト用） */
function randomAction(s: MugioState, rnd: () => number): MugioAction {
  const pos = actorPos(s);
  const hand = s.players[pos].hand;
  const pickOne = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  if (s.pending) return { type: "choose", card: pickOne(hand) };
  const card = pickOne(playableCards(s, pos));
  const kind = s.cards[card];
  const target = ["found", "sniff", "trade", "peek"].includes(kind) ? pickOne(targetsFor(s, pos)) : undefined;
  const give = needsGive(s, pos, card, target) ? pickOne(hand.filter((c) => c !== card)) : undefined;
  return { type: "play", card, target, give };
}

test("どんな配りでも最後まで進み、必ず決着する（人もランダムに操作。人1〜5人）", () => {
  let x = 1;
  const rnd = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const outcomes = { caught: 0, escaped: 0 };
  for (let humans = 1; humans <= 5; humans++) {
    for (let cpus = Math.max(0, 3 - humans); cpus <= 5 - humans; cpus++) {
      for (let seed = 0; seed < 60; seed++) {
        let s = createInitialState({ cpus }, seed * 7919 + cpus, humans);
        assert.equal(s.players.length, humans + cpus);
        assert.equal(s.players.filter((p) => p.seat !== null).length, humans);
        const cardCount = (humans + cpus) * 4;
        let steps = 0;
        while (!s.result) {
          const prev = s;
          assert.ok(++steps < 300, "終わらない");
          const seat = getTurn(s);
          assert.equal(posOfSeat(s, seat), actorPos(s));
          s = ok(applyAction(s, randomAction(s, rnd), seat));
          // カードは増えも減りもしない（出したカード＋手札＝全部）
          const played = s.log.filter((l) => l.card).length;
          assert.equal(total(s) + played, cardCount);
          // 新しい記録を巻き戻すと、前の手札に戻る（画面で、場面を出すまで手札を変えないため）
          const fresh = s.log.slice(prev.log.length);
          for (let me = 0; me < s.players.length; me++) {
            const view = rewindView(s, me, fresh.filter((l) => !l.to || l.to.includes(me)));
            assert.deepEqual(view.counts, prev.players.map((p) => p.hand.length));
            if (!fresh.some((l) => l.card && l.by === me)) assert.deepEqual(view.hand, prev.players[me].hand);
            // 分かっているカードは、必ずその人の手札にある
            // （同じ種類のカードはどれか区別できないので、種類で比べる）
            knownCards(s, me).forEach((cards, pos) => {
              const rest = s.players[pos].hand.map((c) => s.cards[c]);
              for (const c of cards) {
                const at = rest.indexOf(s.cards[c]);
                assert.ok(at >= 0, "分かっているカードが手札にない");
                rest.splice(at, 1);
              }
            });
          }
        }
        outcomes[s.result.how]++;
        const team = s.players.map((p, i) => (p.ally || i === s.result!.holder ? i : -1)).filter((i) => i >= 0);
        if (s.result.how === "escaped") assert.deepEqual(s.result.winners, team);
        else assert.ok(s.result.winners.every((w) => !team.includes(w)));
      }
    }
  }
  assert.ok(outcomes.caught > 0 && outcomes.escaped > 0, `どちらの決着もありうる ${JSON.stringify(outcomes)}`);
  console.log(`    決着：見つかった ${outcomes.caught} / 逃げ切った ${outcomes.escaped}`);
});

test("配るカード：人数ごとの必ず入るカード＋山からランダム。合わせて人数×4枚", () => {
  const poolCount = (k: CardKind) => POOL[k] ?? 0;
  for (let n = 3; n <= 5; n++) {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      const s = createInitialState({ cpus: n - 2 }, seed, 2);
      assert.equal(s.cards.length, n * 4);
      const count = (k: CardKind) => s.cards.filter((c) => c === k).length;
      assert.equal(count("start"), 1);
      assert.equal(count("mugio"), 1);
      // 必ず入るカードはそろっていて、それ以外は山の枚数をこえない
      const req = (k: CardKind) => REQUIRED[n].filter((c) => c === k).length;
      for (const k of new Set([...REQUIRED[n], ...s.cards])) {
        assert.ok(count(k) >= req(k), `${n}人 ${k} が足りない`);
        assert.ok(count(k) <= req(k) + poolCount(k), `${n}人 ${k} が多すぎる`);
      }
      seen.add([...s.cards].sort().join());
      // 同じシードなら同じカード（どの端末でも同じになる）
      assert.deepEqual(createInitialState({ cpus: n - 2 }, seed, 2).cards, s.cards);
    }
    assert.ok(seen.size > 5, `${n}人：ゲームごとにカードの中身が変わる（${seen.size}通り）`);
  }
  // 山が足りること
  const poolSize = Object.values(POOL).reduce((a, b) => a + (b ?? 0), 0);
  for (let n = 3; n <= 5; n++) assert.ok(REQUIRED[n].length + poolSize >= n * 4);
  // deckFor は渡した乱数だけで決まる
  assert.deepEqual(deckFor(4, () => 0), deckFor(4, () => 0));
});

test("人数に合わせて CPU の人数を3〜5人に収める", () => {
  assert.deepEqual(cpuRange(2), [1, 3]);
  assert.deepEqual(cpuRange(3), [0, 2]);
  assert.deepEqual(cpuRange(6), [0, 0]);
  assert.equal(createInitialState({ cpus: 4 }, 1, 5).players.length, 5);
  assert.equal(createInitialState({ cpus: 4 }, 1, 1).players.length, 5);
  assert.equal(createInitialState({ cpus: 0 }, 1, 2).players.length, 3);
});

test("入力した名前：人の席の名前になり、名前がない人は既定の呼び名", () => {
  const s = createInitialState({ cpus: 1 }, 5, 2, ["", "はなこ"]);
  const humans = s.players.filter((p) => p.seat !== null).sort((a, b) => a.seat! - b.seat!);
  assert.deepEqual(humans.map((p) => p.name), [HUMAN_NAMES[0], "はなこ"]);
});

done();

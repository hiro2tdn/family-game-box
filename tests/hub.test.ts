/**
 * 部屋のサーバーのゲームの判定役（src/worker/hub.ts）。部屋の接続はにせもので置きかえて、
 * 届いたメッセージを確かめてから知らせること、ゲームを始めるのがサーバーだけであることを確かめる
 */
import { describe, expect, test } from "vitest";
import { GameHub, type HubState } from "../src/worker/hub";
import { findRules } from "../src/platform/rules";
import { lobbyKey, type ClientMessage, type Match, type ServerMessage } from "../src/platform/online/sync";
import { replay } from "../src/platform/session";

function setup(members: number[]) {
  const online = new Set(members);
  const inbox = new Map<number, ServerMessage[]>();
  let stored: HubState | undefined;
  let seed = 1000;
  const hub = new GameHub({
    online: () => [...online].sort((a, b) => a - b),
    send: (to, msg) => inbox.set(to, [...(inbox.get(to) ?? []), msg]),
    load: async () => stored,
    save: async (s) => {
      stored = JSON.parse(JSON.stringify(s));
    },
    newSeed: () => seed++,
  });
  const got = (m: number, t?: ServerMessage["t"]) => (inbox.get(m) ?? []).filter((x) => !t || x.t === t);
  const clear = () => inbox.clear();
  const send = (from: number, msg: ClientMessage) => hub.message(from, msg);
  return { hub, online, got, clear, send, stored: () => stored };
}

/** 2人でリバーシを始める（2人とも「準備OK」） */
async function startReversi() {
  const h = setup([0, 1]);
  await h.hub.join(0);
  await h.hub.join(1);
  const lobby = { gameId: "reversi", options: {}, hostSeat: 0 as const };
  await h.send(0, { t: "lobby", lobby });
  await h.send(0, { t: "ready", key: lobbyKey(lobby) });
  expect(h.got(0, "start")).toHaveLength(0);
  await h.send(1, { t: "ready", key: lobbyKey(lobby) });
  const start = h.got(1, "start")[0] as Extract<ServerMessage, { t: "start" }>;
  expect(start).toBeTruthy();
  expect(h.got(0, "start")).toHaveLength(1);
  h.clear();
  return { ...h, match: start.match };
}

describe("ゲームを始める", () => {
  test("みんなの「準備OK」がそろったらサーバーが始め、席はサーバーが決める", async () => {
    const { match } = await startReversi();
    expect(match.session.gameId).toBe("reversi");
    expect(match.seats[0]).toBe(0);
    expect(match.seats[1]).toBe(1);
    expect(match.session.seed).toBe(1000);
  });

  test("2人以上のときは「始める」（一人用）では始められない", async () => {
    const h = setup([0, 1]);
    await h.hub.join(0);
    await h.hub.join(1);
    await h.send(0, { t: "start" });
    expect(h.got(0, "start")).toHaveLength(0);
  });

  test("一人なら「始める」で CPU と始まる", async () => {
    const h = setup([0]);
    await h.hub.join(0);
    await h.send(0, { t: "start" });
    const s = h.got(0, "start")[0] as Extract<ServerMessage, { t: "start" }>;
    expect(s.match.session.players).toBe(2);
    expect(s.match.session.cpuLevel).toBe(1);
  });
});

describe("操作を確かめる", () => {
  const firstMove = (m: Match) => {
    const g = findRules("reversi")!;
    const st = replay(g, m.session).state;
    const turn = g.getTurn(st);
    return { turn, action: g.cpuAction!(st, turn, 1, 0) };
  };

  test("自分の番の正しい操作は、ほかの人に知らされる", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    const who = h.match.seats.indexOf(turn);
    await h.send(who, { t: "entry", index: 0, entry: { kind: "action", player: turn, action }, seed: h.match.session.seed });
    expect(h.got(1 - who, "entry")).toHaveLength(1);
    expect(h.stored()!.match!.session.log).toHaveLength(1);
  });

  test("ほかの人の席の操作は受け付けず、正しいゲームを送り返す", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    const other = h.match.seats.indexOf(1 - turn);
    await h.send(other, { t: "entry", index: 0, entry: { kind: "action", player: turn, action }, seed: h.match.session.seed });
    expect(h.got(1 - other, "entry")).toHaveLength(0);
    expect(h.got(other, "sync")).toHaveLength(1);
  });

  test("ルールに合わない操作は受け付けない", async () => {
    const h = await startReversi();
    const { turn } = firstMove(h.match);
    const who = h.match.seats.indexOf(turn);
    await h.send(who, { t: "entry", index: 0, entry: { kind: "action", player: turn, action: { x: 0, y: 0 } }, seed: h.match.session.seed });
    expect(h.got(1 - who, "entry")).toHaveLength(0);
    expect(h.got(who, "sync")).toHaveLength(1);
  });

  test("おかしな形のメッセージでも止まらない", async () => {
    const h = await startReversi();
    await h.send(0, { t: "entry", index: 0, entry: null as never, seed: h.match.session.seed });
    await h.send(0, { t: "lobby", lobby: { gameId: "nope" } as never });
    await h.send(0, null as never);
    expect(h.got(0, "sync")).toHaveLength(1);
  });

  test("CPU の席の操作は部屋の誰からでも受け付ける", async () => {
    const h = setup([0]);
    await h.hub.join(0);
    await h.send(0, { t: "lobby", lobby: { gameId: "reversi", options: {}, hostSeat: 1 } });
    await h.send(0, { t: "start" });
    const m = (h.got(0, "start")[0] as Extract<ServerMessage, { t: "start" }>).match;
    expect(m.seats[0]).toBe(1);
    const { turn, action } = firstMove(m);
    expect(turn).toBe(0); // 黒（席0）が CPU
    await h.send(0, { t: "entry", index: 0, entry: { kind: "action", player: 0, action }, seed: m.session.seed });
    expect(h.got(0, "sync")).toHaveLength(0);
    expect(h.stored()!.match!.session.log).toHaveLength(1);
  });

  test("CPU の席の降参は受け付けない", async () => {
    const h = setup([0]);
    await h.hub.join(0);
    await h.send(0, { t: "lobby", lobby: { gameId: "reversi", options: {}, hostSeat: 1 } });
    await h.send(0, { t: "start" });
    const m = (h.got(0, "start")[0] as Extract<ServerMessage, { t: "start" }>).match;
    await h.send(0, { t: "entry", index: 0, entry: { kind: "resign", player: 0 }, seed: m.session.seed });
    expect(h.got(0, "sync")).toHaveLength(1);
  });
});

describe("ゲームのあと", () => {
  test("降参して、みんなが「もう一度」を押すと、新しい種で次のゲームが始まる", async () => {
    const h = await startReversi();
    await h.send(0, { t: "entry", index: 0, entry: { kind: "resign", player: h.match.seats[0] }, seed: h.match.session.seed });
    expect(h.got(1, "entry")).toHaveLength(1);
    await h.send(0, { t: "again", seed: h.match.session.seed });
    expect(h.got(1, "start")).toHaveLength(0);
    await h.send(1, { t: "again", seed: h.match.session.seed });
    const s = h.got(1, "start")[0] as Extract<ServerMessage, { t: "start" }>;
    expect(s.match.session.seed).not.toBe(h.match.session.seed);
  });

  test("ゲームの途中の「もう一度」は受け付けない", async () => {
    const h = await startReversi();
    await h.send(0, { t: "again", seed: h.match.session.seed });
    expect(h.got(1, "again")).toHaveLength(0);
  });

  test("「ゲーム選択に戻る」で、みんなゲーム選択に戻る", async () => {
    const h = await startReversi();
    await h.send(1, { t: "setup", quit: true });
    expect(h.got(0, "setup")[0]).toEqual({ t: "setup", by: 1 });
    expect(h.stored()!.match).toBeNull();
  });
});

describe("部屋に入る・出る", () => {
  test("入り直した人には、今のゲームを含む部屋の状態を全部送る", async () => {
    const h = await startReversi();
    h.online.delete(1);
    await h.hub.left(1, false);
    h.online.add(1);
    await h.hub.join(1);
    const st = h.got(1, "state")[0] as Extract<ServerMessage, { t: "state" }>;
    expect(st.match?.session.seed).toBe(h.match.session.seed);
    expect(st.roster).toEqual([0, 1]);
  });

  test("ほしい色が使われていたら、空いている色になる", async () => {
    const h = setup([0, 1]);
    await h.hub.join(0);
    await h.hub.join(1);
    await h.send(0, { t: "name", name: "あ", color: 2 });
    await h.send(1, { t: "name", name: "い", color: 2 });
    const last = h.got(0, "roster").at(-1) as Extract<ServerMessage, { t: "roster" }>;
    expect(last.colors[0]).toBe(2);
    expect(last.colors[1]).toBe(0);
    expect(last.names).toEqual(["あ", "い"]);
  });

  test("保存したものから、サーバーが入れかわっても続きから遊べる", async () => {
    const h = await startReversi();
    const saved = h.stored()!;
    const hub2 = new GameHub({
      online: () => [0, 1],
      send: () => {},
      load: async () => saved,
      save: async () => {},
      newSeed: () => 1,
    });
    const sent: ServerMessage[] = [];
    // 入り直したときに、同じゲームが届く
    (hub2 as unknown as { io: { send: (to: number, m: ServerMessage) => void } }).io.send = (_to, m) => sent.push(m);
    await hub2.join(0);
    expect((sent[0] as Extract<ServerMessage, { t: "state" }>).match?.session.seed).toBe(h.match.session.seed);
  });
});

describe("みんなが同時にこっそり選ぶゲーム", () => {
  /** 3人で「なかよし？ひとりじめ？」を始める */
  async function startTrust() {
    const h = setup([0, 1, 2]);
    for (const m of [0, 1, 2]) await h.hub.join(m);
    const lobby = { gameId: "trust", options: {}, hostSeat: "random" as const };
    await h.send(0, { t: "lobby", lobby });
    for (const m of [0, 1, 2]) await h.send(m, { t: "ready", key: lobbyKey(lobby) });
    const match = (h.got(0, "start")[0] as Extract<ServerMessage, { t: "start" }>).match;
    h.clear();
    const seed = match.session.seed;
    const pick = (m: number, value: string, index = 0) =>
      h.send(m, { t: "entry", index, entry: { kind: "action", player: match.seats[m], action: { type: "pick", value } }, seed });
    return { ...h, match, seed, pick };
  }

  test("選んだものは、みんなが選ぶまで配らず、選んだ席だけを知らせる", async () => {
    const h = await startTrust();
    await h.pick(0, "grab");
    for (const m of [0, 1, 2]) expect(h.got(m, "entry")).toHaveLength(0);
    expect(h.got(1, "held")).toEqual([{ t: "held", seed: h.seed, seats: [h.match.seats[0]] }]);
    expect(JSON.stringify(h.got(1))).not.toContain("grab");
    expect(h.stored()!.match!.session.log).toHaveLength(0);

    await h.pick(1, "share");
    expect((h.got(2, "held").at(-1) as Extract<ServerMessage, { t: "held" }>).seats).toEqual([h.match.seats[0], h.match.seats[1]].sort());
    expect(JSON.stringify(h.got(2))).not.toContain("share");

    // 最後の人が選んだら、届いた順にまとめて、みんなに配る
    await h.pick(2, "share");
    for (const m of [0, 1, 2]) {
      const e = h.got(m, "entries");
      expect(e).toHaveLength(1);
      const msg = e[0] as Extract<ServerMessage, { t: "entries" }>;
      expect(msg.index).toBe(0);
      expect(msg.entries.map((x) => x.player)).toEqual([0, 1, 2].map((m) => h.match.seats[m]));
    }
    const saved = h.stored()!;
    expect(saved.match!.session.log).toHaveLength(3);
    expect(saved.held.entries).toHaveLength(0);
    const st = replay(findRules("trust")!, saved.match!.session).state as { round: number };
    expect(st.round).toBe(1);
  });

  test("送り直してもらうと、自分の選んだものだけが入ったゲームが届く", async () => {
    const h = await startTrust();
    await h.pick(0, "grab");
    await h.send(0, { t: "need-sync" });
    await h.send(1, { t: "need-sync" });
    const mine = (h.got(0, "sync")[0] as Extract<ServerMessage, { t: "sync" }>).match;
    const other = (h.got(1, "sync")[0] as Extract<ServerMessage, { t: "sync" }>).match;
    expect(mine.session.log).toHaveLength(1);
    expect(mine.held).toEqual([h.match.seats[0]]);
    expect(other.session.log).toHaveLength(0);
    expect(other.held).toEqual([h.match.seats[0]]);
    expect(JSON.stringify(other)).not.toContain("grab");
  });

  test("同じ操作を送り直しても1つだけ。もう選んだ人は選び直せない", async () => {
    const h = await startTrust();
    await h.pick(0, "grab");
    await h.pick(0, "grab");
    expect(h.got(1, "held")).toHaveLength(1);
    await h.pick(0, "share", 1);
    expect(h.got(0, "sync")).toHaveLength(1);
    expect(h.stored()!.held.entries).toHaveLength(1);
  });

  test("選んでいる途中で降参したら、預かったものは配らずに捨てる", async () => {
    const h = await startTrust();
    await h.pick(0, "grab");
    await h.send(1, { t: "entry", index: 0, entry: { kind: "resign", player: h.match.seats[1] }, seed: h.seed });
    for (const m of [0, 1, 2]) {
      const sync = h.got(m, "sync")[0] as Extract<ServerMessage, { t: "sync" }>;
      expect(sync.match.session.log).toEqual([{ kind: "resign", player: h.match.seats[1] }]);
      expect(sync.match.held).toBeUndefined();
    }
    expect(h.stored()!.held.entries).toHaveLength(0);
  });

  test("サーバーが入れかわっても、預かったものは残る", async () => {
    const h = await startTrust();
    await h.pick(0, "grab");
    const saved = h.stored()!;
    const sent: ServerMessage[] = [];
    const hub2 = new GameHub({
      online: () => [0, 1, 2],
      send: (_to, msg) => sent.push(msg),
      load: async () => saved,
      save: async () => {},
      newSeed: () => 1,
    });
    await hub2.message(1, { t: "entry", index: 0, entry: { kind: "action", player: h.match.seats[1], action: { type: "pick", value: "share" } }, seed: h.seed });
    await hub2.message(2, { t: "entry", index: 0, entry: { kind: "action", player: h.match.seats[2], action: { type: "pick", value: "share" } }, seed: h.seed });
    const e = sent.find((m) => m.t === "entries") as Extract<ServerMessage, { t: "entries" }>;
    expect(e.entries).toHaveLength(3);
  });
});

describe("こっそり選ぶゲームを、サーバーを通して最後まで遊ぶ", () => {
  const ids = ["auction", "bingo", "gems", "hoi", "rowcards", "rpscards", "stock", "sushi", "trust", "cave", "yubisuma", "tataite", "wordwolf", "fakeartist"];
  test.each(ids)("%s", async (id) => {
    const g = findRules(id)!;
    expect(g.secretChoices).toBeTypeOf("function");
    const members = Array.from({ length: Math.max(3, g.minPlayers) }, (_, i) => i);
    const h = setup(members);
    for (const m of members) await h.hub.join(m);
    const lobby = { gameId: id, options: g.defaultOptions, hostSeat: "random" as const };
    await h.send(0, { t: "lobby", lobby });
    for (const m of members) await h.send(m, { t: "ready", key: lobbyKey(lobby) });
    const start = h.got(0, "start")[0] as Extract<ServerMessage, { t: "start" }>;
    expect(start).toBeTruthy();
    const seed = start.match.session.seed;
    let secretSteps = 0;
    for (let step = 0; step < 3000; step++) {
      h.clear();
      // それぞれの人の手元のゲーム（サーバーが送るもの）
      for (const m of members) await h.send(m, { t: "need-sync" });
      const views = members.map((m) => (h.got(m, "sync")[0] as Extract<ServerMessage, { t: "sync" }>).match);
      const pub = h.stored()!.match!;
      const held = h.stored()!.held.entries;
      for (const m of members) {
        // ほかの人が選んで預かっているものは、その人の手元に入っていない
        const others = held.filter((x) => x.by !== m).map((x) => JSON.stringify(x.entry));
        expect(views[m].session.log.slice(pub.session.log.length).map((x) => JSON.stringify(x)).some((x) => others.includes(x))).toBe(false);
      }
      if (held.length) secretSteps++;
      const r0 = replay(g, pub.session);
      if (r0.result) break;
      // 手元のゲームで番の人が、CPU の手を送る
      let sent = false;
      for (const m of members) {
        const seat = views[m].seats[m];
        const st = replay(g, views[m].session);
        const actors = g.getActors ? g.getActors(st.state) : [g.getTurn(st.state)];
        if (!actors.includes(seat) || views[m].held?.includes(seat)) continue;
        const action = g.cpuAction!(st.state, seat, seed + step * 7 + m, 1);
        await h.send(m, { t: "entry", index: views[m].session.log.length, entry: { kind: "action", player: seat, action }, seed });
        sent = true;
        break;
      }
      expect(sent).toBe(true);
    }
    expect(replay(g, h.stored()!.match!.session).result).not.toBeNull();
    expect(secretSteps).toBeGreaterThan(0);
  });
});

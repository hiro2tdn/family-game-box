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

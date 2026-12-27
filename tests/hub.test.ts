/**
 * 部屋のサーバーのゲームの判定役（src/worker/hub.ts）。部屋の接続はにせもので置きかえて、
 * 届いたメッセージを確かめてから知らせること、ゲームを始めるのがサーバーだけであること、
 * スマホに送るのはその人の見え方だけ（乱数の種や履歴は送らない）であること、CPU の手をサーバーが指すことを確かめる
 */
import { LOOK_PARTS } from "../src/shared/avatar";
import { describe, expect, test } from "vitest";
import { GameHub, type HubState } from "../src/worker/hub";
import { findRules } from "../src/platform/rules";
import { lobbyKey, type ClientMessage, type MatchView, type ServerMessage } from "../src/platform/online/sync";
import { replay } from "../src/platform/session";

type Msg<T extends ServerMessage["t"]> = Extract<ServerMessage, { t: T }>;

function setup(members: number[], e2e = false) {
  const online = new Set(members);
  const inbox = new Map<number, ServerMessage[]>();
  let stored: HubState | undefined;
  let seed = 1000;
  const hub = new GameHub(
    {
      online: () => [...online].sort((a, b) => a - b),
      send: (to, msg) => inbox.set(to, [...(inbox.get(to) ?? []), JSON.parse(JSON.stringify(msg))]),
      load: async () => stored,
      save: async (s) => {
        stored = JSON.parse(JSON.stringify(s));
      },
      newSeed: () => seed++,
    },
    e2e,
  );
  const got = (m: number, t?: ServerMessage["t"]) => (inbox.get(m) ?? []).filter((x) => !t || x.t === t);
  const clear = () => inbox.clear();
  const send = (from: number, msg: ClientMessage) => hub.message(from, msg);
  /** その人の手元の、今のゲーム（届いた最後の見え方） */
  const viewOf = (m: number): MatchView => {
    const list = got(m).filter((x): x is Msg<"start" | "step" | "sync"> => x.t === "start" || x.t === "step" || x.t === "sync");
    return list.at(-1)!.match;
  };
  return { hub, online, got, clear, send, viewOf, stored: () => stored };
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
  const start = h.got(1, "start")[0] as Msg<"start">;
  expect(start).toBeTruthy();
  expect(h.got(0, "start")).toHaveLength(1);
  h.clear();
  return { ...h, match: start.match };
}

/** 今の番の人と、その人の正しい手 */
function firstMove(view: MatchView) {
  const g = findRules("reversi")!;
  const turn = g.getTurn(view.state);
  return { turn, action: g.cpuAction!(view.state, turn, 1, 0) };
}

describe("ゲームを始める", () => {
  test("みんなの「準備OK」がそろったらサーバーが始め、席はサーバーが決める", async () => {
    const { match, stored } = await startReversi();
    expect(match.gameId).toBe("reversi");
    expect(match.seats[0]).toBe(0);
    expect(match.seats[1]).toBe(1);
    expect(match.step).toBe(0);
    expect(match.result).toBeNull();
    // 種はサーバーだけが持つ。スマホに送るのは種とは別の id
    expect(stored()!.match!.session.seed).toBe(1000);
    expect(match.id).toBe(1001);
    expect(match).not.toHaveProperty("session");
    expect(JSON.stringify(match)).not.toContain("1000");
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
    const s = h.got(0, "start")[0] as Msg<"start">;
    expect(s.match.players).toBe(2);
    expect(s.match.cpuLevel).toBe(1);
  });
});

describe("操作を確かめる", () => {
  test("自分の番の正しい操作は、みんなに新しい見え方で知らされる", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    const who = h.match.seats.indexOf(turn);
    await h.send(who, { t: "act", id: h.match.id, step: 0, action });
    for (const m of [0, 1]) {
      const st = h.got(m, "step") as Msg<"step">[];
      expect(st).toHaveLength(1);
      expect(st[0].match.step).toBe(1);
      expect(st[0].cpu).toBeUndefined();
    }
    expect(h.stored()!.match!.session.log).toHaveLength(1);
  });

  test("番でない人の操作は受け付けず、理由を送り返す", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    const other = h.match.seats.indexOf(1 - turn);
    await h.send(other, { t: "act", id: h.match.id, step: 0, action });
    expect(h.got(1 - other, "step")).toHaveLength(0);
    expect(h.got(other, "reject")).toHaveLength(1);
    expect(h.stored()!.match!.session.log).toHaveLength(0);
  });

  test("ルールに合わない操作は受け付けない", async () => {
    const h = await startReversi();
    const { turn } = firstMove(h.match);
    const who = h.match.seats.indexOf(turn);
    await h.send(who, { t: "act", id: h.match.id, step: 0, action: { x: 0, y: 0 } });
    expect(h.got(1 - who, "step")).toHaveLength(0);
    expect((h.got(who, "reject")[0] as Msg<"reject">).id).toBe(h.match.id);
  });

  test("同じ画面から同じ操作が2回届いたら（二度押し）、1回だけ", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    const who = h.match.seats.indexOf(turn);
    await h.send(who, { t: "act", id: h.match.id, step: 0, action });
    await h.send(who, { t: "act", id: h.match.id, step: 0, action });
    expect(h.stored()!.match!.session.log).toHaveLength(1);
    expect(h.got(who, "reject")).toHaveLength(0);
  });

  test("前の画面から送られた、もうできない操作は黙って捨てる", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    const who = h.match.seats.indexOf(turn);
    await h.send(who, { t: "act", id: h.match.id, step: 0, action });
    await h.send(who, { t: "act", id: h.match.id, step: 0, action: { x: 0, y: 0 } });
    expect(h.got(who, "reject")).toHaveLength(0);
    expect(h.stored()!.match!.session.log).toHaveLength(1);
  });

  test("違うゲームの操作や、まだ届いていない画面からの操作には、ゲーム全体を送り直す", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    const who = h.match.seats.indexOf(turn);
    await h.send(who, { t: "act", id: h.match.id + 5, step: 0, action });
    await h.send(who, { t: "act", id: h.match.id, step: 3, action });
    expect(h.got(who, "sync")).toHaveLength(2);
    expect(h.stored()!.match!.session.log).toHaveLength(0);
  });

  test("おかしな形のメッセージでも止まらない", async () => {
    const h = await startReversi();
    await h.send(0, { t: "act", id: h.match.id, step: "x" as never, action: undefined });
    await h.send(0, { t: "act", id: h.match.id, step: 0, action: null });
    await h.send(0, { t: "lobby", lobby: { gameId: "nope" } as never });
    await h.send(0, null as never);
    expect(h.stored()!.match!.session.log).toHaveLength(0);
  });
});

describe("CPU の手はサーバーが指す", () => {
  test("CPU が先なら、始めてすぐ CPU が指す", async () => {
    const h = setup([0]);
    await h.hub.join(0);
    await h.send(0, { t: "lobby", lobby: { gameId: "reversi", options: {}, hostSeat: 1 } });
    await h.send(0, { t: "start" });
    const start = h.got(0, "start")[0] as Msg<"start">;
    expect(start.match.seats[0]).toBe(1);
    expect(start.match.step).toBe(0);
    const step = h.got(0, "step") as Msg<"step">[];
    expect(step).toHaveLength(1);
    expect(step[0].cpu).toBe(true);
    expect(step[0].match.step).toBe(1);
    expect(h.stored()!.match!.session.log).toEqual([expect.objectContaining({ kind: "action", player: 0 })]);
  });

  test("人が指すと、続けて CPU が指す（最後まで）", async () => {
    const h = setup([0]);
    await h.hub.join(0);
    await h.send(0, { t: "lobby", lobby: { gameId: "reversi", options: {}, hostSeat: 0, cpuLevel: 0 } });
    await h.send(0, { t: "start" });
    for (let i = 0; i < 80; i++) {
      const view = h.viewOf(0);
      if (view.result) break;
      const { turn, action } = firstMove(view);
      expect(turn).toBe(0);
      const before = view.step;
      await h.send(0, { t: "act", id: view.id, step: view.step, action });
      const after = h.viewOf(0);
      expect(after.step).toBeGreaterThan(before);
      if (!after.result) expect(findRules("reversi")!.getTurn(after.state)).toBe(0);
    }
    expect(h.viewOf(0).result).not.toBeNull();
  });

  test("CPU の席は降参できず、ほかの人の席の操作もできない", async () => {
    const h = setup([0]);
    await h.hub.join(0);
    await h.send(0, { t: "lobby", lobby: { gameId: "reversi", options: {}, hostSeat: 0 } });
    await h.send(0, { t: "start" });
    const view = h.viewOf(0);
    await h.send(0, { t: "resign", id: view.id });
    // 降参は自分の席（0）のもの。CPU（席1）の勝ち
    expect(h.viewOf(0).result?.winner).toBe(1);
  });
});

describe("スマホに送るのは、その席に見えるものだけ", () => {
  test("ルールの view があれば、ゲームの途中はそれを通した状態を送り、勝負がついたら全部送る", async () => {
    const g = findRules("reversi")!;
    g.view = (s, seat) => ({ ...(s as object), seen: seat });
    try {
      const h = await startReversi();
      expect((h.match.state as { seen: number }).seen).toBe(h.match.seats[1]);
      await h.send(0, { t: "need-sync" });
      expect(((h.got(0, "sync")[0] as Msg<"sync">).match.state as { seen: number }).seen).toBe(h.match.seats[0]);
      await h.send(0, { t: "resign", id: h.match.id });
      const end = (h.got(1, "step")[0] as Msg<"step">).match;
      expect(end.result).not.toBeNull();
      expect(end.state).not.toHaveProperty("seen");
    } finally {
      delete g.view;
    }
  });

  test("ゲームに参加していない人には、state を送らない", async () => {
    const h = await startReversi();
    h.online.add(2);
    await h.hub.join(2);
    const st = h.got(2, "state")[0] as Msg<"state">;
    expect(st.match?.id).toBe(h.match.id);
    expect(st.match?.state).toBeNull();
  });
});

describe("ゲームのあと", () => {
  test("降参して、みんなが「もう一度」を押すと、新しい種で次のゲームが始まる", async () => {
    const h = await startReversi();
    await h.send(0, { t: "resign", id: h.match.id });
    expect((h.got(1, "step")[0] as Msg<"step">).match.result?.reason).toBe("降参");
    await h.send(0, { t: "again", id: h.match.id });
    expect(h.got(1, "start")).toHaveLength(0);
    await h.send(1, { t: "again", id: h.match.id });
    const s = h.got(1, "start")[0] as Msg<"start">;
    expect(s.match.id).not.toBe(h.match.id);
    expect(h.stored()!.match!.session.seed).not.toBe(1000);
  });

  test("ゲームの途中の「もう一度」は受け付けない", async () => {
    const h = await startReversi();
    await h.send(0, { t: "again", id: h.match.id });
    expect(h.got(1, "again")).toHaveLength(0);
  });

  test("「準備に戻る」で、みんなゲーム選択（ゲームのページ）に戻る", async () => {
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
    const st = h.got(1, "state")[0] as Msg<"state">;
    expect(st.match?.id).toBe(h.match.id);
    expect(st.roster).toEqual([0, 1]);
  });

  test("色は入った順に決まり、接続が切れても変わらない。部屋を出た人の色は、次に入る人が使う", async () => {
    const h = setup([0, 1, 2]);
    for (const m of [0, 1, 2] as const) await h.hub.join(m);
    await h.send(0, { t: "name", name: "あ" });
    const colors = () => (h.got(0, "roster").at(-1) as Msg<"roster">).colors;
    expect(colors()).toEqual([0, 1, 2]);

    // 2人の接続が切れている間にほかの人が名前を変え、入った順と逆に戻ってきても、同じ色
    for (const m of [1, 2]) {
      h.online.delete(m);
      await h.hub.left(m, false);
    }
    await h.send(0, { t: "name", name: "い" });
    for (const m of [2, 1]) {
      h.online.add(m);
      await h.hub.join(m);
    }
    expect(colors()).toEqual([0, 1, 2]);

    h.online.delete(1);
    await h.hub.left(1, true);
    expect(colors()).toEqual([0, -1, 2]);
    h.online.add(1);
    await h.hub.join(1);
    expect(colors()).toEqual([0, 1, 2]);
  });

  test("見た目をみんなに知らせ、部屋を出たら消す", async () => {
    const h = setup([0, 1]);
    await h.hub.join(0);
    await h.hub.join(1);
    const look = LOOK_PARTS.map(() => 1);
    await h.send(1, { t: "name", name: "い", look });
    // 見た目のない（前の版の）名前の知らせでは、見た目は変わらない
    await h.send(1, { t: "name", name: "う" });
    expect((h.got(0, "roster").at(-1) as Msg<"roster">).looks).toEqual([null, look]);
    h.online.delete(1);
    await h.hub.left(1, true);
    expect((h.got(0, "roster").at(-1) as Msg<"roster">).looks).toEqual([null, null]);
  });

  test("保存したものから、サーバーが入れかわっても続きから遊べる", async () => {
    const h = await startReversi();
    const saved = h.stored()!;
    const sent: ServerMessage[] = [];
    const hub2 = new GameHub({
      online: () => [0, 1],
      send: (_to, m) => sent.push(m),
      load: async () => saved,
      save: async () => {},
      newSeed: () => 1,
    });
    await hub2.join(0);
    expect((sent[0] as Msg<"state">).match?.id).toBe(h.match.id);
  });

  test("前の版で保存したゲーム（id のないもの）は使わない", async () => {
    const h = await startReversi();
    const saved = JSON.parse(JSON.stringify(h.stored()!));
    delete saved.match.id;
    const sent: ServerMessage[] = [];
    const hub2 = new GameHub({ online: () => [0], send: (_to, m) => sent.push(m), load: async () => saved, save: async () => {}, newSeed: () => 1 });
    await hub2.join(0);
    expect((sent[0] as Msg<"state">).match).toBeNull();
  });
});

describe("みんなが同時にこっそり選ぶゲーム", () => {
  /** 3人で「数字オークション」を始める */
  async function startPicks() {
    const h = setup([0, 1, 2]);
    for (const m of [0, 1, 2]) await h.hub.join(m);
    const lobby = { gameId: "auction", options: {}, hostSeat: "random" as const };
    await h.send(0, { t: "lobby", lobby });
    for (const m of [0, 1, 2]) await h.send(m, { t: "ready", key: lobbyKey(lobby) });
    const match = (h.got(0, "start")[0] as Msg<"start">).match;
    h.clear();
    const id = match.id;
    const pick = (m: number, value: number, step = 0) => h.send(m, { t: "act", id, step, action: { type: "pick", value } });
    return { ...h, match, id, pick };
  }

  test("選んだものは、みんなが選ぶまで配らず、選んだ席だけを知らせる", async () => {
    const h = await startPicks();
    await h.pick(0, 13);
    // 選んだ人には、自分の選んだものが入った見え方が届く
    const mine = (h.got(0, "step")[0] as Msg<"step">).match;
    expect(mine.step).toBe(1);
    expect(mine.held).toEqual([h.match.seats[0]]);
    for (const m of [1, 2]) expect(h.got(m, "step")).toHaveLength(0);
    expect(h.got(1, "held")).toEqual([{ t: "held", id: h.id, seats: [h.match.seats[0]] }]);
    expect(JSON.stringify(h.got(1))).not.toContain('"value":13');
    expect(h.stored()!.match!.session.log).toHaveLength(0);

    await h.pick(1, 7);
    expect((h.got(2, "held").at(-1) as Msg<"held">).seats).toEqual([h.match.seats[0], h.match.seats[1]].sort());
    expect(JSON.stringify(h.got(2))).not.toContain('"value":7');

    // 最後の人が選んだら、届いた順にまとめて足し、みんなに配る
    await h.pick(2, 7);
    for (const m of [0, 1, 2]) {
      const v = h.viewOf(m);
      expect(v.step).toBe(3);
      expect(v.held).toBeUndefined();
    }
    const saved = h.stored()!;
    expect(saved.match!.session.log.map((x) => x.player)).toEqual([0, 1, 2].map((m) => h.match.seats[m]));
    expect(saved.held.entries).toHaveLength(0);
    const st = replay(findRules("auction")!, saved.match!.session).state as { round: number };
    expect(st.round).toBe(1);
  });

  test("送り直してもらうと、自分の選んだものだけが入ったゲームが届く", async () => {
    const h = await startPicks();
    await h.pick(0, 13);
    await h.send(0, { t: "need-sync" });
    await h.send(1, { t: "need-sync" });
    const mine = (h.got(0, "sync")[0] as Msg<"sync">).match;
    const other = (h.got(1, "sync")[0] as Msg<"sync">).match;
    expect(mine.step).toBe(1);
    expect(mine.held).toEqual([h.match.seats[0]]);
    expect(other.step).toBe(0);
    expect(other.held).toEqual([h.match.seats[0]]);
    expect(JSON.stringify(other)).not.toContain('"value":13');
  });

  test("同じ操作を送り直しても1つだけ。もう選んだ人は選び直せない", async () => {
    const h = await startPicks();
    await h.pick(0, 13);
    await h.pick(0, 13);
    expect(h.got(1, "held")).toHaveLength(1);
    await h.pick(0, 7, 1);
    expect(h.got(0, "reject")).toHaveLength(1);
    expect(h.stored()!.held.entries).toHaveLength(1);
  });

  test("選んでいる途中で降参したら、預かったものは配らずに捨てる", async () => {
    const h = await startPicks();
    await h.pick(0, 13);
    await h.send(1, { t: "resign", id: h.id });
    for (const m of [0, 1, 2]) {
      const v = h.viewOf(m);
      expect(v.result?.reason).toBe("降参");
      expect(v.step).toBe(1);
      expect(v.held).toBeUndefined();
    }
    expect(h.stored()!.match!.session.log).toEqual([{ kind: "resign", player: h.match.seats[1] }]);
    expect(h.stored()!.held.entries).toHaveLength(0);
  });

  test("サーバーが入れかわっても、預かったものは残る", async () => {
    const h = await startPicks();
    await h.pick(0, 13);
    const saved = h.stored()!;
    let stored: HubState | undefined;
    const hub2 = new GameHub({
      online: () => [0, 1, 2],
      send: () => {},
      load: async () => saved,
      save: async (s) => {
        stored = s;
      },
      newSeed: () => 1,
    });
    await hub2.message(1, { t: "act", id: h.id, step: 0, action: { type: "pick", value: 7 } });
    await hub2.message(2, { t: "act", id: h.id, step: 0, action: { type: "pick", value: 7 } });
    expect(stored!.match!.session.log).toHaveLength(3);
  });

  test("CPU の選んだものも預かり、人には見せない（画面の確認用のサーバーで、一人と CPU 2人）", async () => {
    const h = setup([0], true);
    await h.hub.join(0);
    await h.send(0, { t: "lobby", lobby: { gameId: "auction", options: {}, hostSeat: "random", cpus: 2 } });
    await h.send(0, { t: "start" });
    const start = (h.got(0, "start")[0] as Msg<"start">).match;
    expect(start.players).toBe(3);
    const seat = start.seats[0];
    const cpus = [0, 1, 2].filter((s) => s !== seat);
    expect((h.got(0, "held").at(-1) as Msg<"held">).seats).toEqual(cpus);
    expect(h.stored()!.match!.session.log).toHaveLength(0);
    const picks = JSON.stringify(h.stored()!.held.entries.map((e) => e.entry));
    expect(picks).toContain("pick");
    await h.send(0, { t: "act", id: start.id, step: 0, action: { type: "pick", value: 7 } });
    // 自分が選ぶと、みんなの選んだものがそろって配られ、CPU は次の回をまた選んで預ける
    expect(h.stored()!.match!.session.log).toHaveLength(3);
    expect(h.stored()!.held.entries).toHaveLength(2);
    expect(h.viewOf(0).step).toBe(3);
  });
});

describe("こっそり選ぶゲームを、サーバーを通して最後まで遊ぶ", () => {
  const ids = ["auction", "rowcards", "sushi", "cave", "tataite", "wordwolf", "fakeartist"];
  test.each(ids)("%s", async (id) => {
    const g = findRules(id)!;
    expect(g.secretChoices).toBeTypeOf("function");
    const members = Array.from({ length: Math.max(3, g.minPlayers) }, (_, i) => i);
    const h = setup(members);
    for (const m of members) await h.hub.join(m);
    const lobby = { gameId: id, options: g.defaultOptions, hostSeat: "random" as const };
    await h.send(0, { t: "lobby", lobby });
    for (const m of members) await h.send(m, { t: "ready", key: lobbyKey(lobby) });
    const start = h.got(0, "start")[0] as Msg<"start">;
    expect(start).toBeTruthy();
    let secretSteps = 0;
    for (let step = 0; step < 3000; step++) {
      h.clear();
      // それぞれの人の手元のゲーム（サーバーが送るもの）
      for (const m of members) await h.send(m, { t: "need-sync" });
      const views = members.map((m) => (h.got(m, "sync")[0] as Msg<"sync">).match);
      const pub = h.stored()!.match!;
      const held = h.stored()!.held.entries;
      for (const m of members) {
        // 手元のゲームに入っているのは、配った操作と自分が選んで預けた操作だけ
        expect(views[m].step).toBe(pub.session.log.length + held.filter((x) => x.by === m).length);
      }
      if (held.length) secretSteps++;
      if (views[0].result) break;
      // 手元のゲームで番の人が、CPU の手を送る
      let sent = false;
      for (const m of members) {
        const seat = views[m].seats[m];
        const st = views[m].state;
        const actors = g.getActors ? g.getActors(st) : [g.getTurn(st)];
        if (!actors.includes(seat) || views[m].held?.includes(seat)) continue;
        const action = g.cpuAction!(st, seat, 7 + step * 7 + m, 1);
        await h.send(m, { t: "act", id: views[m].id, step: views[m].step, action });
        expect(h.got(m, "reject")).toEqual([]);
        sent = true;
        break;
      }
      expect(sent).toBe(true);
    }
    expect(replay(g, h.stored()!.match!.session).result).not.toBeNull();
    expect(secretSteps).toBeGreaterThan(0);
  });
});

describe("操作の番号（つなぎ直したときの送り直し）", () => {
  test("届いた番号を見え方で知らせ、同じ番号の操作が送り直されても2回数えない", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    await h.send(turn, { t: "act", id: h.match.id, step: 0, action, n: 7 });
    expect(h.viewOf(turn)).toMatchObject({ step: 1, acked: 7 });
    expect(h.viewOf(1 - turn)).not.toHaveProperty("acked");
    h.clear();
    await h.send(turn, { t: "act", id: h.match.id, step: 0, action, n: 7 });
    expect(h.got(turn)).toEqual([]);
    expect(h.stored()!.match!.session.log).toHaveLength(1);
    // つなぎ直したときの見え方にも入る
    await h.hub.join(turn);
    expect((h.got(turn, "state")[0] as Msg<"state">).match).toMatchObject({ acked: 7 });
  });

  test("だめだった操作も届いたと数えて保存し、あとで送り直されても動かない", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    const wait = 1 - turn;
    await h.send(wait, { t: "act", id: h.match.id, step: 0, action, n: 5 });
    expect(h.got(wait, "reject")).toHaveLength(1);
    expect(h.stored()!.acks[wait]).toBe(5);
    await h.send(turn, { t: "act", id: h.match.id, step: 0, action, n: 1 });
    const reply = firstMove(h.viewOf(wait));
    await h.send(wait, { t: "act", id: h.match.id, step: 1, action: reply.action, n: 5 });
    expect(h.stored()!.match!.session.log).toHaveLength(1);
  });

  test("新しいゲームでは番号を数え直す", async () => {
    const h = await startReversi();
    const { turn, action } = firstMove(h.match);
    await h.send(turn, { t: "act", id: h.match.id, step: 0, action, n: 7 });
    await h.send(0, { t: "start", restartOf: h.match.id });
    expect(h.stored()!.acks).toEqual([]);
  });
});

/**
 * 部屋のゲームの判定役（部屋の Durable Object の中で動く。room.ts が使う）。
 *
 * 部屋の人の名前と色、ゲーム選択、「準備OK」、遊んでいるゲーム（開始条件と操作の履歴）、「もう一度」を持ち、
 * スマホから届いたメッセージを確かめてから、部屋のみんなに知らせる。持っているものが正で、スマホはそれに合わせる。
 *
 * - ゲームを始めるのはサーバーだけ。乱数の種もサーバーが決める（スマホが有利な配り方を選べない）
 * - 操作はルール（src/platform/rules.ts）で確かめる。自分の席の操作だけを受け付け、CPU の席の操作は部屋の誰からでも受け付ける
 *   （CPU の手を考えるのはスマホ。サーバーで考えると計算の時間がかかるため。ルールに合う手かはサーバーが確かめる）
 * - みんなが同時にこっそり選ぶゲーム（ルールの secretChoices）では、選び終わっていない人がいる間、届いた操作を預かる。
 *   ほかの人には「選んだ」ことだけを知らせ（held）、みんなが選んだらまとめて配る（entries）。
 *   スマホは自分の選んだ操作だけを持っているので、送るゲームはその人ごとに作る（viewFor）
 * - ゴースト（live）とスタンプは、確かめずに配るだけ（勝ち負けに関係しない）
 *
 * 料金を抑えるため、届いたメッセージを扱うときだけ動く（タイマーは使わない）。
 */
import type { MemberId } from "../shared/room-protocol";
import { findRules, DEFAULT_GAME_ID, type AnyGameRules } from "../platform/rules";
import { makeSession, replay, type LogEntry } from "../platform/session";
import { cleanCpuLevel, type GameResult } from "../platform/types";
import {
  againReady,
  assignSeats,
  classifyEntry,
  cleanLive,
  cleanName,
  cleanStamp,
  COLOR_NAMES,
  cpuSeatsOf,
  displayName,
  fitsPlayers,
  isColor,
  lobbyKey,
  normalizeMatch,
  readyAll,
  resolveColor,
  seatColorsFor,
  seatCountFor,
  seatNames,
  seatOfMember,
  type ClientMessage,
  type HostSeatChoice,
  type Lobby,
  type Match,
  type ReadyState,
  type ServerMessage,
  type Votes,
} from "../platform/online/sync";

/** 保存する、部屋のゲームの状態 */
export interface HubState {
  lobby: Lobby;
  ready: ReadyState;
  match: Match | null;
  votes: Votes;
  /** 部屋にいる人の名前（names[人の番号]） */
  names: string[];
  /** 部屋にいる人の色（colors[人の番号]。決まっていなければ -1） */
  colors: number[];
  /** 預かっている操作（seed のゲームの、まだ配っていない操作。届いた順。by は送ってきた人） */
  held: Held;
}

export interface Held {
  seed: number;
  entries: { by: MemberId; entry: LogEntry }[];
}

const noHeld = (): Held => ({ seed: -1, entries: [] });

/** 判定役が使う、部屋の機能 */
export interface HubIO {
  /** 今部屋につながっている人（番号の小さい順） */
  online(): MemberId[];
  send(to: MemberId, msg: ServerMessage): void;
  load(): Promise<HubState | undefined>;
  save(state: HubState): Promise<void>;
  /** ゲームの乱数の種（0 以上 0x7fffffff 未満の整数） */
  newSeed(): number;
}

const defaultLobby = (): Lobby => {
  const g = findRules(DEFAULT_GAME_ID)!;
  return { gameId: g.id, options: g.defaultOptions, hostSeat: "random" };
};

export const emptyHub = (): HubState => ({
  lobby: defaultLobby(),
  ready: { key: "", members: [] },
  match: null,
  votes: { seed: -1, members: [] },
  names: [],
  colors: [],
  held: noHeld(),
});

const isMember = (m: unknown): m is MemberId => typeof m === "number" && Number.isInteger(m) && m >= 0 && m < 16;

/** 届いたゲーム選択を確かめる（ないゲームなら null） */
export function cleanLobby(v: unknown, e2e: boolean): Lobby | null {
  if (!v || typeof v !== "object") return null;
  const x = v as Partial<Lobby>;
  const g = findRules(x.gameId, e2e);
  if (!g) return null;
  const hostSeat: HostSeatChoice = x.hostSeat === 0 || x.hostSeat === 1 ? x.hostSeat : "random";
  const lobby: Lobby = { gameId: g.id, options: x.options === undefined ? g.defaultOptions : x.options, hostSeat };
  if (typeof x.cpus === "number" && Number.isInteger(x.cpus) && x.cpus >= 0 && x.cpus <= 8) lobby.cpus = x.cpus;
  if (x.cpuLevel !== undefined) lobby.cpuLevel = cleanCpuLevel(x.cpuLevel);
  if (x.page === true) lobby.page = true;
  return lobby;
}

/** 届いた履歴の1件を確かめる（形が違えば null） */
function cleanEntry(v: unknown): LogEntry | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Partial<LogEntry> & { action?: unknown };
  if (typeof e.player !== "number" || !Number.isInteger(e.player) || e.player < 0) return null;
  if (e.kind === "resign") return { kind: "resign", player: e.player };
  if (e.kind === "action") return { kind: "action", player: e.player, action: e.action };
  return null;
}

/** 今のゲームの状態（履歴の長さごとに覚えておき、操作のたびに最初から再現しなくて済むようにする） */
interface Replayed {
  seed: number;
  len: number;
  state: unknown;
  result: GameResult | null;
}

export class GameHub {
  private s: HubState | null = null;
  private cache: Replayed | null = null;

  constructor(
    private io: HubIO,
    /** 画面の確認（e2e）用のサーバーか（人だけで遊ぶゲームも、一人で CPU と始められる） */
    private e2e = false,
  ) {}

  /** 部屋が片付けられた（保存したものも消えた） */
  reset() {
    this.s = null;
    this.cache = null;
  }

  private async state(): Promise<HubState> {
    if (!this.s) {
      const saved = await this.io.load();
      this.s = saved ? { ...emptyHub(), ...saved } : emptyHub();
      // 前の版で保存したものや、ルールが変わって再現できなくなったゲームは使わない
      if (this.s.match && !this.replayed(this.s.match)) this.s.match = null;
    }
    return this.s;
  }

  private rules(match: Match): AnyGameRules | undefined {
    return findRules(match.session.gameId, this.e2e);
  }

  /** そのゲームの今の状態（再現できなければ null） */
  private replayed(match: Match): Replayed | null {
    const c = this.cache;
    if (c && c.seed === match.session.seed && c.len === match.session.log.length) return c;
    const g = this.rules(match);
    if (!g) return null;
    try {
      const r = replay(g, match.session);
      if (r.error) return null;
      this.cache = { seed: match.session.seed, len: match.session.log.length, state: r.state, result: r.result };
      return this.cache;
    } catch {
      return null;
    }
  }

  private broadcast(msg: ServerMessage, except?: MemberId) {
    for (const m of this.io.online()) if (m !== except) this.io.send(m, msg);
  }

  /** 今のゲームで預かっている操作 */
  private heldOf(s: HubState): Held["entries"] {
    return s.match && s.held.seed === s.match.session.seed ? s.held.entries : [];
  }

  /** 預かっている操作のある席 */
  private heldSeats(s: HubState): number[] {
    return [...new Set(this.heldOf(s).map((h) => h.entry.player))].sort((a, b) => a - b);
  }

  /** member に送るゲーム：配った履歴に、その人が送って預かっている操作を足し、預かっている席を付ける */
  private viewFor(s: HubState, member: MemberId): Match | null {
    const cur = s.match;
    const held = this.heldOf(s);
    if (!cur || held.length === 0) return cur;
    const mine = held.filter((h) => h.by === member).map((h) => h.entry);
    return { ...cur, session: { ...cur.session, log: [...cur.session.log, ...mine] }, held: this.heldSeats(s) };
  }

  /** member に今のゲームを送り直す（食い違ったとき） */
  private sendSync(s: HubState, member: MemberId) {
    const view = this.viewFor(s, member);
    this.io.send(member, view ? { t: "sync", match: view } : { t: "setup" });
  }

  private rosterMsg(s: HubState): ServerMessage {
    return { t: "roster", members: this.io.online(), names: s.names, colors: s.colors };
  }

  /** member が部屋につながった（つながり直した）：今の部屋の状態を全部送り、ほかの人に知らせる */
  async join(member: MemberId) {
    const s = await this.state();
    s.names[member] ??= "";
    s.colors[member] ??= -1;
    for (let i = 0; i < s.names.length; i++) s.names[i] ??= "";
    for (let i = 0; i < s.colors.length; i++) s.colors[i] ??= -1;
    this.io.send(member, {
      t: "state",
      roster: this.io.online(),
      names: s.names,
      colors: s.colors,
      lobby: s.lobby,
      ready: s.ready,
      match: this.viewFor(s, member),
      votes: s.votes,
    });
    this.broadcast(this.rosterMsg(s), member);
  }

  /** member の接続が切れた。final なら「部屋を出る」で出た（名前と色を空ける） */
  async left(member: MemberId, final: boolean) {
    const s = await this.state();
    if (final) {
      s.names[member] = "";
      s.colors[member] = -1;
      this.broadcast({ t: "gone", member });
    }
    this.broadcast(this.rosterMsg(s));
    // 待っていた人がいなくなって、「準備OK」や「もう一度」がそろうことがある
    await this.autoStart(s);
    await this.io.save(s);
  }

  async message(from: MemberId, msg: ClientMessage) {
    if (!msg || typeof msg !== "object") return;
    const s = await this.state();
    switch (msg.t) {
      case "name": {
        this.setProfile(s, from, cleanName(msg.name), isColor(msg.color) ? msg.color : -1);
        this.broadcast(this.rosterMsg(s));
        await this.io.save(s);
        break;
      }
      case "lobby": {
        const lobby = cleanLobby(msg.lobby, this.e2e);
        if (!lobby) return;
        s.lobby = lobby;
        this.broadcast({ t: "lobby", lobby }, from);
        await this.io.save(s);
        break;
      }
      case "ready": {
        // 今のゲーム選択に対する「準備OK」だけを数え、押した人の一覧をみんな（押した人も）に知らせる
        if (s.match || msg.key !== lobbyKey(s.lobby)) return;
        const members = [...new Set([...(s.ready.key === msg.key ? s.ready.members : []), from])].sort((a, b) => a - b);
        s.ready = { key: msg.key, members };
        this.broadcast({ t: "ready", key: msg.key, members });
        await this.autoStart(s);
        await this.io.save(s);
        break;
      }
      case "start": {
        const cur = s.match;
        if (typeof msg.restartOf === "number") {
          // ゲームの途中の「やり直す」：そのゲームに参加していて、まだ勝負がついていないときだけ
          if (!cur || msg.restartOf !== cur.session.seed || seatOfMember(cur, from) === null) return;
          if (this.replayed(cur)?.result) return;
          const g = this.rules(cur);
          if (!g) return;
          this.startMatch(s, g, cur.session.options, cpuSeatsOf(cur).length, cur.session.cpuLevel, { restartOf: msg.restartOf, by: from });
        } else {
          // 一人のときの「始める」（2人以上は「準備OK」がそろってから）
          if (cur && !this.replayed(cur)?.result) return;
          if (this.io.online().length !== 1) return;
          const g = findRules(s.lobby.gameId, this.e2e);
          if (!g) return;
          this.startMatch(s, g, s.lobby.options, s.lobby.cpus, s.lobby.cpuLevel);
        }
        await this.io.save(s);
        break;
      }
      case "entry":
        await this.entry(s, from, msg);
        break;
      case "need-sync":
        this.sendSync(s, from);
        break;
      case "setup": {
        // ゲーム選択に戻る：ゲームに参加した人だけ（途中から入ってきて待っている人は戻せない）
        if (!s.match) return;
        if (seatOfMember(s.match, from) === null) {
          this.sendSync(s, from);
          return;
        }
        this.endMatch(s);
        this.broadcast(msg.quit ? { t: "setup", by: from } : { t: "setup" }, from);
        await this.io.save(s);
        break;
      }
      case "stamp": {
        const stamp = cleanStamp(msg.stamp);
        if (stamp !== null) this.broadcast({ t: "stamp", by: from, stamp }, from);
        break;
      }
      case "again": {
        const cur = s.match;
        if (!cur || msg.seed !== cur.session.seed || !this.replayed(cur)?.result) return;
        const members = s.votes.seed === msg.seed ? s.votes.members : [];
        if (!members.includes(from)) s.votes = { seed: msg.seed, members: [...members, from].sort((a, b) => a - b) };
        this.broadcast({ t: "again", by: from, seed: msg.seed }, from);
        await this.autoStart(s);
        await this.io.save(s);
        break;
      }
      case "live": {
        // ゲーム中の様子：今のゲームに参加している人のものだけを、ほかの人へ配る
        const cur = s.match;
        const data = cleanLive(msg.data);
        if (!cur || msg.seed !== cur.session.seed || data === undefined || seatOfMember(cur, from) === null) return;
        this.broadcast({ t: "live", by: from, seed: msg.seed, data }, from);
        break;
      }
    }
  }

  /**
   * 操作が届いた：確かめて履歴に足し、ほかの人に知らせる。だめなら送った人に正しいゲームを送り返す。
   * みんなが同時にこっそり選ぶゲームで、まだ選んでいない人がいれば、配らずに預かる
   */
  private async entry(s: HubState, from: MemberId, msg: { index: number; entry: LogEntry; seed: number }) {
    const cur = s.match;
    if (!cur) {
      this.io.send(from, { t: "setup" });
      return;
    }
    const fix = () => this.sendSync(s, from);
    const entry = cleanEntry(msg.entry);
    if (msg.seed !== cur.session.seed || !entry || typeof msg.index !== "number") return fix();
    // 自分の席の操作だけ。CPU の席の操作（降参はできない）は、部屋の誰からでも受け付ける
    const mine = seatOfMember(cur, from);
    const cpu = entry.kind === "action" && cpuSeatsOf(cur).includes(entry.player);
    if (mine === null && !cpu) return fix();
    if (mine !== entry.player && !cpu) return fix();
    // 送った人の手元の履歴（配った履歴＋その人が送って預かっている操作）と比べる
    const held = this.heldOf(s);
    const view = [...cur.session.log, ...held.filter((h) => h.by === from).map((h) => h.entry)];
    const kind = classifyEntry(view, msg.index, entry);
    if (kind === "duplicate") return;
    if (kind === "gap") return fix();
    const g = this.rules(cur);
    const base = this.replayed(cur);
    if (!g || !base || base.result) return fix();
    const seed = cur.session.seed;
    const index = cur.session.log.length;

    if (entry.kind === "resign") {
      // 降参で勝負がつく：預かっていた操作は配らずに捨てる。降参のあとの結果は、再現の決まり（session.ts）で決める
      s.match = { ...cur, session: { ...cur.session, log: [...cur.session.log, entry] } };
      s.held = noHeld();
      this.cache = null;
      if (held.length) {
        for (const m of this.io.online()) this.sendSync(s, m);
      } else {
        this.broadcast({ t: "entry", index, entry, seed }, from);
        if (kind === "conflict") fix();
      }
      await this.io.save(s);
      return;
    }

    // 預かっている操作のあとに、届いた操作を足してみる
    let state = base.state;
    try {
      for (const h of held) {
        const r = g.applyAction(state, h.entry.kind === "action" ? h.entry.action : null, h.entry.player);
        if (!r.ok) throw new Error(r.reason);
        state = r.state;
      }
    } catch {
      // 預かっていた操作が使えない（ルールが変わったなど）：捨てて、みんなに送り直す
      s.held = noHeld();
      for (const m of this.io.online()) this.sendSync(s, m);
      await this.io.save(s);
      return;
    }
    let r: ReturnType<AnyGameRules["applyAction"]>;
    try {
      r = g.applyAction(state, entry.action, entry.player);
    } catch {
      return fix();
    }
    if (!r.ok) return fix();

    if (g.secretChoices?.(r.state)) {
      // まだ選んでいない人がいる：預かって、選んだ席だけを知らせる
      s.held = { seed, entries: [...held, { by: from, entry }] };
      this.broadcast({ t: "held", seed, seats: this.heldSeats(s) });
      if (kind === "conflict") fix();
      await this.io.save(s);
      return;
    }

    // 配る（預かっていた操作があれば、それもまとめて）
    const entries = [...held.map((h) => h.entry), entry];
    s.match = { ...cur, session: { ...cur.session, log: [...cur.session.log, ...entries] } };
    s.held = noHeld();
    this.cache = { seed, len: index + entries.length, state: r.state, result: g.getResult(r.state) };
    if (held.length) {
      this.broadcast({ t: "entries", index, entries, seed });
    } else {
      // 同時に送られた手（conflict）は後ろに足し、送った人には順番を直したゲーム全体を送り返す
      this.broadcast({ t: "entry", index, entry, seed }, from);
      if (kind === "conflict") fix();
    }
    await this.io.save(s);
  }

  /** 「準備OK」や「もう一度」がそろっていれば、ゲームを始める */
  private async autoStart(s: HubState) {
    const online = this.io.online();
    if (online.length === 0) return;
    const cur = s.match;
    if (!cur) {
      if (s.ready.key !== lobbyKey(s.lobby) || !readyAll(online, s.ready.members)) return;
      const g = findRules(s.lobby.gameId, this.e2e);
      if (g) this.startMatch(s, g, s.lobby.options, s.lobby.cpus, s.lobby.cpuLevel);
      return;
    }
    if (s.votes.seed !== cur.session.seed || !this.replayed(cur)?.result) return;
    if (!againReady(cur, online, s.votes.members)) return;
    const g = this.rules(cur);
    // CPU の数と強さも前のゲームと同じにする（人が増えたら、席の数の範囲に収まるように減る）
    if (g) this.startMatch(s, g, cur.session.options, cpuSeatsOf(cur).length, cur.session.cpuLevel);
  }

  /**
   * 今部屋にいる人でゲームを始めて、みんなに知らせる。cpus は入れる CPU の数（席の数を選べるゲームだけ）、
   * cpuLevel は CPU の強さ（CPU が入るときだけ使う）
   */
  private startMatch(
    s: HubState,
    g: AnyGameRules,
    options: unknown,
    cpus: number | undefined,
    cpuLevel: unknown,
    restart?: { restartOf: number; by: MemberId },
  ) {
    const roster = this.io.online();
    if (!fitsPlayers(g, roster.length)) return;
    const seatCount = seatCountFor(g, roster.length, cpus);
    const seed = this.io.newSeed();
    // 自分の席を選べないとき（ゲーム選択に欄が出ないとき）は、前に選んだものを使わずランダムにする
    const hostSeat = seatCount === 2 && roster.length <= 2 && !g.usesNames ? s.lobby.hostSeat : "random";
    const seats = assignSeats(roster, hostSeat, seed, seatCount);
    const colors = seatColorsFor(seats, seats.map((_, m) => s.colors[m] ?? -1), seatCount);
    // CPU の席の呼び名は、その席の色の名前
    const names = g.usesNames
      ? seatNames(seats, seats.map((_, m) => displayName(s.names, m)), seatCount).map((n, i) => n || COLOR_NAMES[colors[i]])
      : undefined;
    const session = makeSession(g.id, options, seed, seatCount, names);
    if (g.cpuAction && roster.length < seatCount) session.cpuLevel = cleanCpuLevel(cpuLevel);
    const match: Match = { session, seats, colors };
    // 開始オプションがおかしくて始められないゲームは始めない
    const prev = this.cache;
    if (!this.replayed(match)) {
      this.cache = prev;
      return;
    }
    this.endMatch(s);
    s.match = match;
    this.broadcast(restart ? { t: "start", match, ...restart } : { t: "start", match });
  }

  /** ゲームを終えて、ゲーム選択の状態にする（「準備OK」「もう一度」はやり直し） */
  private endMatch(s: HubState) {
    s.match = null;
    s.held = noHeld();
    s.ready = { key: "", members: [] };
    s.votes = { seed: -1, members: [] };
  }

  /**
   * その人の名前と色を覚える。色はほしい色（want）がほかの人に使われていなければそれ、使われていたら空いている色。
   * 部屋につながっていない人の色は空ける
   */
  private setProfile(s: HubState, member: MemberId, name: string, want: number) {
    const online = new Set(this.io.online());
    s.names[member] = name;
    const colors = s.colors.map((c, m) => (online.has(m) || m === member ? c : -1));
    colors[member] = resolveColor(want, colors.filter((c, m) => m !== member && isColor(c)));
    for (let i = 0; i < colors.length; i++) colors[i] ??= -1;
    for (let i = 0; i < s.names.length; i++) s.names[i] ??= "";
    s.colors = colors;
  }
}

/** 保存してあった状態を確かめる（形の違うものは捨てる） */
export function cleanHubState(v: unknown, e2e: boolean): HubState | undefined {
  if (!v || typeof v !== "object") return undefined;
  const x = v as Partial<HubState>;
  const s = emptyHub();
  s.lobby = cleanLobby(x.lobby, e2e) ?? s.lobby;
  if (x.ready && typeof x.ready.key === "string" && Array.isArray(x.ready.members)) {
    s.ready = { key: x.ready.key, members: x.ready.members.filter(isMember) };
  }
  s.match = normalizeMatch(x.match);
  if (x.votes && typeof x.votes.seed === "number" && Array.isArray(x.votes.members)) {
    s.votes = { seed: x.votes.seed, members: x.votes.members.filter(isMember) };
  }
  if (x.held && typeof x.held.seed === "number" && Array.isArray(x.held.entries)) {
    const entries: Held["entries"] = [];
    for (const h of x.held.entries) {
      const entry = cleanEntry(h?.entry);
      if (entry && isMember(h?.by)) entries.push({ by: h.by, entry });
    }
    s.held = { seed: x.held.seed, entries };
  }
  if (Array.isArray(x.names)) s.names = x.names.map(cleanName);
  if (Array.isArray(x.colors)) s.colors = x.colors.map((c) => (isColor(c) ? c : -1));
  return s;
}

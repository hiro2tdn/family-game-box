/**
 * 部屋のゲームの判定役（部屋の Durable Object の中で動く。room.ts が使う）。
 *
 * 部屋の人の名前と色、ゲーム選択、「準備OK」、遊んでいるゲーム（開始条件と操作の履歴）、「もう一度」を持ち、
 * スマホから届いたメッセージを確かめてから、部屋のみんなに知らせる。持っているものが正で、スマホはそれに合わせる。
 *
 * - ゲームを始めるのはサーバーだけ。乱数の種もサーバーが決める（スマホが有利な配り方を選べない）
 * - 乱数の種と操作の履歴はスマホに送らない。送るのは人ごとの見え方（MatchView。ルールの view で、その席に見えるものだけ）。
 *   だから、ほかの人の手札や、この先のサイコロの目・山札の並びはスマホからは分からない
 * - 操作はルール（src/platform/rules.ts）で確かめる。自分の席の操作だけを受け付ける
 * - CPU の手もサーバーが考える（スマホは CPU の手札などを知らないため）。人の操作のあと、CPU の番が続くかぎり指す。
 *   画面は CPU の操作を少し間を置いて出す（peer.ts）ので、サーバーはタイマーを使わない
 * - みんなが同時にこっそり選ぶゲーム（ルールの secretChoices）では、選び終わっていない人がいる間、届いた操作を預かる。
 *   ほかの人には「選んだ」ことだけを知らせ（held）、みんなが選んだらまとめて配る。
 *   預けた人の見え方には、その人が選んだ操作を入れる（viewFor）
 * - ゴースト（live）とスタンプは、確かめずに配るだけ（勝ち負けに関係しない）
 *
 * 料金を抑えるため、届いたメッセージを扱うときだけ動く（タイマーは使わない）。
 */
import { cleanLook, cleanLooks, type Look } from "../shared/avatar";
import type { MemberId } from "../shared/room-protocol";
import { findRules, DEFAULT_GAME_ID, type AnyGameRules } from "../platform/rules";
import { mixSeed } from "../platform/random";
import { makeSession, playerCount, replay, type LogEntry } from "../platform/session";
import { cleanCpuLevel, type GameResult } from "../platform/types";
import {
  againReady,
  assignSeats,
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
  freeColor,
  isActNumber,
  seatColorsFor,
  seatCountFor,
  seatNames,
  seatOfMember,
  type ClientMessage,
  type HostSeatChoice,
  type Lobby,
  type Match,
  type MatchView,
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
  /** 部屋にいる人の見た目（looks[人の番号]。届いていなければ null） */
  looks: (Look | null)[];
  /** 預かっている操作（id のゲームの、まだ配っていない操作。届いた順。by は送ってきた人。CPU の操作は -1） */
  held: Held;
  /** 今のゲームで届いた操作の番号のうち、一番新しいもの（acks[人の番号]。まだなければ 0） */
  acks: number[];
}

export interface Held {
  id: number;
  entries: { by: MemberId | -1; entry: LogEntry }[];
}

const noHeld = (): Held => ({ id: -1, entries: [] });

/** 判定役が使う、部屋の機能 */
export interface HubIO {
  /** 今部屋につながっている人（番号の小さい順） */
  online(): MemberId[];
  send(to: MemberId, msg: ServerMessage): void;
  load(): Promise<HubState | undefined>;
  save(state: HubState): Promise<void>;
  /** ゲームの乱数の種（0 以上 0x7fffffff 未満の整数）。ゲームの id にも使う */
  newSeed(): number;
}

/** 人の操作のあとに CPU が続けて指す手の数の上限（CPU どうしで長く続くゲームでも、1回の処理が長くなりすぎないように） */
const CPU_STEPS_MAX = 400;

const defaultLobby = (): Lobby => {
  const g = findRules(DEFAULT_GAME_ID)!;
  return { gameId: g.id, options: g.defaultOptions, hostSeat: "random" };
};

export const emptyHub = (): HubState => ({
  lobby: defaultLobby(),
  ready: { key: "", members: [] },
  match: null,
  votes: { id: -1, members: [] },
  names: [],
  colors: [],
  looks: [],
  held: noHeld(),
  acks: [],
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

/** 保存してあった履歴の1件を確かめる（形が違えば null） */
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
  id: number;
  len: number;
  state: unknown;
  result: GameResult | null;
}

/** 操作を足した結果（だめなら理由） */
type Applied = { ok: true } | { ok: false; reason: string };

export class GameHub {
  private s: HubState | null = null;
  private cache: Replayed | null = null;
  /** その人が最後に送った操作（同じ画面から同じ操作が2回届いたら、2回目は捨てる。二度押し） */
  private lastAct = new Map<MemberId, string>();

  constructor(
    private io: HubIO,
    /** 画面の確認（e2e）用のサーバーか（人だけで遊ぶゲームも、一人で CPU と始められる） */
    private e2e = false,
  ) {}

  /** 部屋が片付けられた（保存したものも消えた） */
  reset() {
    this.s = null;
    this.cache = null;
    this.lastAct.clear();
  }

  private async state(): Promise<HubState> {
    if (!this.s) {
      const saved = await this.io.load();
      this.s = saved ? { ...emptyHub(), ...saved } : emptyHub();
      // 前の版で保存したもの（id のないもの）や、ルールが変わって再現できなくなったゲームは使わない
      if (this.s.match && (!(this.s.match.id >= 0) || !this.replayed(this.s.match))) {
        this.s.match = null;
        this.s.held = noHeld();
      }
    }
    return this.s;
  }

  private rules(match: Match): AnyGameRules | undefined {
    return findRules(match.session.gameId, this.e2e);
  }

  /** そのゲームの今の状態（配った履歴まで。預かっている操作は入れない。再現できなければ null） */
  private replayed(match: Match): Replayed | null {
    const c = this.cache;
    if (c && c.id === match.id && c.len === match.session.log.length) return c;
    const g = this.rules(match);
    if (!g) return null;
    try {
      const r = replay(g, match.session);
      if (r.error) return null;
      this.cache = { id: match.id, len: match.session.log.length, state: r.state, result: r.result };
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
    return s.match && s.held.id === s.match.id ? s.held.entries : [];
  }

  /** 預かっている操作のある席 */
  private heldSeats(s: HubState): number[] {
    return [...new Set(this.heldOf(s).map((h) => h.entry.player))].sort((a, b) => a - b);
  }

  /** 配った履歴のあとに、預かっている操作のうち keep に合うものを足した状態（足せなければ null） */
  private withHeld(s: HubState, g: AnyGameRules, base: unknown, keep: (h: Held["entries"][number]) => boolean): { state: unknown; count: number } | null {
    let state = base;
    let count = 0;
    try {
      for (const h of this.heldOf(s)) {
        if (!keep(h) || h.entry.kind !== "action") continue;
        const r = g.applyAction(state, h.entry.action, h.entry.player);
        if (!r.ok) return null;
        state = r.state;
        count++;
      }
    } catch {
      return null;
    }
    return { state, count };
  }

  /**
   * member に送るゲーム（その人の見え方）：配った履歴に、その人が送って預かっている操作を足した状態を、
   * ルールの view でその人の席に見えるものだけにする（勝負がついたら全部）。参加していない人には state は null
   */
  private viewFor(s: HubState, member: MemberId): MatchView | null {
    const cur = s.match;
    const g = cur && this.rules(cur);
    const base = cur && this.replayed(cur);
    if (!cur || !g || !base) return null;
    const seat = seatOfMember(cur, member);
    let state: unknown = null;
    let step = cur.session.log.length;
    if (base.result) {
      state = base.state;
    } else if (seat !== null) {
      const mine = this.withHeld(s, g, base.state, (h) => h.by === member);
      state = mine?.state ?? base.state;
      step += mine?.count ?? 0;
      if (g.view) state = g.view(state, seat);
    }
    const { session } = cur;
    const view: MatchView = {
      id: cur.id,
      gameId: session.gameId,
      options: session.options,
      players: playerCount(session),
      seats: cur.seats,
      step,
      state,
      result: base.result,
    };
    if (session.names) view.names = session.names;
    if (session.cpuLevel !== undefined) view.cpuLevel = session.cpuLevel;
    if (cur.colors) view.colors = cur.colors;
    const held = base.result ? [] : this.heldSeats(s);
    if (held.length) view.held = held;
    if (s.acks[member]) view.acked = s.acks[member];
    return view;
  }

  /** member に今のゲームを送り直す（食い違ったとき） */
  private sendSync(s: HubState, member: MemberId) {
    const view = this.viewFor(s, member);
    this.io.send(member, view ? { t: "sync", match: view } : { t: "setup" });
  }

  /** ゲームが進んだことを、みんなにそれぞれの見え方で知らせる */
  private sendStep(s: HubState, extra: { cpu?: boolean; quiet?: boolean }) {
    for (const m of this.io.online()) {
      const view = this.viewFor(s, m);
      if (view) this.io.send(m, { t: "step", match: view, ...extra });
    }
  }

  private rosterMsg(s: HubState): ServerMessage {
    return { t: "roster", members: this.io.online(), names: s.names, colors: s.colors, looks: s.looks };
  }

  /** member が部屋につながった（つながり直した）：今の部屋の状態を全部送り、ほかの人に知らせる */
  async join(member: MemberId) {
    const s = await this.state();
    s.names[member] ??= "";
    // 色は、部屋に入ったときに空いているものに決め、「部屋を出る」まで変えない（接続が切れても、ほかの人には回さない）
    if (!isColor(s.colors[member])) s.colors[member] = freeColor(s.colors);
    this.fillLooks(s, member);
    for (let i = 0; i < s.names.length; i++) s.names[i] ??= "";
    for (let i = 0; i < s.colors.length; i++) s.colors[i] ??= -1;
    this.io.send(member, {
      t: "state",
      roster: this.io.online(),
      names: s.names,
      colors: s.colors,
      looks: s.looks,
      lobby: s.lobby,
      ready: s.ready,
      match: this.viewFor(s, member),
      votes: s.votes,
    });
    this.broadcast(this.rosterMsg(s), member);
  }

  /** member の接続が切れた。final なら「部屋を出る」で出た（名前・色・見た目を空ける） */
  async left(member: MemberId, final: boolean) {
    const s = await this.state();
    if (final) {
      s.names[member] = "";
      s.colors[member] = -1;
      s.looks[member] = null;
      if (s.acks[member]) s.acks[member] = 0;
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
        s.names[from] = cleanName(msg.name);
        for (let i = 0; i < s.names.length; i++) s.names[i] ??= "";
        s.looks[from] = cleanLook(msg.look) ?? s.looks[from] ?? null;
        this.fillLooks(s, from);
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
          if (!cur || msg.restartOf !== cur.id || seatOfMember(cur, from) === null) return;
          if (this.replayed(cur)?.result) return;
          const g = this.rules(cur);
          if (!g) return;
          this.startMatch(s, g, cur.session.options, cpuSeatsOf(cur, playerCount(cur.session)).length, cur.session.cpuLevel, {
            restartOf: msg.restartOf,
            by: from,
          });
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
      case "act":
        await this.act(s, from, msg);
        break;
      case "resign":
        await this.resign(s, from, msg);
        break;
      case "need-sync":
        this.sendSync(s, from);
        break;
      case "setup": {
        // ゲームの準備に戻る：ゲームに参加した人だけ（途中から入ってきて待っている人は戻せない）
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
        if (!cur || msg.id !== cur.id || !this.replayed(cur)?.result) return;
        const members = s.votes.id === msg.id ? s.votes.members : [];
        if (!members.includes(from)) s.votes = { id: msg.id, members: [...members, from].sort((a, b) => a - b) };
        this.broadcast({ t: "again", by: from, id: msg.id }, from);
        await this.autoStart(s);
        await this.io.save(s);
        break;
      }
      case "live": {
        // ゲーム中の様子：今のゲームに参加している人のものだけを、ほかの人へ配る
        const cur = s.match;
        const data = cleanLive(msg.data);
        if (!cur || msg.id !== cur.id || data === undefined || seatOfMember(cur, from) === null) return;
        this.broadcast({ t: "live", by: from, id: msg.id, data }, from);
        break;
      }
    }
  }

  /**
   * 操作が届いた：その人の席の操作としてルールで確かめ、足してみんなに知らせる。続けて CPU の番なら CPU が指す。
   * 前の画面から送られた操作（step が古い）がだめなときは、何もしない（もう新しい見え方が届いている）。
   * 今の画面から送られた操作がだめなときは、理由を送り返す
   */
  private async act(s: HubState, from: MemberId, msg: { id: number; step: number; action: unknown; n?: number }) {
    const cur = s.match;
    if (!cur) {
      this.io.send(from, { t: "setup" });
      return;
    }
    const seat = seatOfMember(cur, from);
    const base = this.replayed(cur);
    const g = this.rules(cur);
    if (msg.id !== cur.id || seat === null || !base || !g || typeof msg.step !== "number") return this.sendSync(s, from);
    if (base.result) return;
    const now = this.viewFor(s, from)?.step ?? 0;
    if (msg.step > now) return this.sendSync(s, from);
    // つなぎ直して送り直された操作のうち、もう届いていたものは捨てる。ルールに合わなかった操作も「届いた」と数えて保存する
    // （あとで送り直されたときに、合うようになっていて勝手に動くことがないように）
    if (isActNumber(msg.n)) {
      if (msg.n <= (s.acks[from] ?? 0)) return;
      for (let i = 0; i <= from; i++) s.acks[i] ??= 0;
      s.acks[from] = msg.n;
    }
    // 二度押し：同じ画面から、同じ操作がもう一度届いた
    let key: string;
    try {
      key = JSON.stringify([cur.id, msg.step, msg.action]) ?? "";
    } catch {
      return;
    }
    if (this.lastAct.get(from) === key) return this.io.save(s);
    this.lastAct.set(from, key);
    const r = this.apply(s, g, seat, msg.action, from);
    if (!r.ok) {
      if (msg.step === now) this.io.send(from, { t: "reject", id: cur.id, reason: r.reason });
      await this.io.save(s);
      return;
    }
    this.runCpu(s, g);
    await this.io.save(s);
  }

  /** 降参が届いた：勝負がつく。預かっていた操作は配らずに捨てる。降参のあとの結果は、再現の決まり（session.ts）で決める */
  private async resign(s: HubState, from: MemberId, msg: { id: number }) {
    const cur = s.match;
    if (!cur) {
      this.io.send(from, { t: "setup" });
      return;
    }
    const seat = seatOfMember(cur, from);
    const base = this.replayed(cur);
    if (msg.id !== cur.id || seat === null || !base) return this.sendSync(s, from);
    if (base.result) return;
    s.match = { ...cur, session: { ...cur.session, log: [...cur.session.log, { kind: "resign", player: seat }] } };
    s.held = noHeld();
    this.cache = null;
    this.sendStep(s, {});
    await this.io.save(s);
  }

  /**
   * seat の席の操作を、配った履歴と預かっている操作のあとに足してみる。ルールに合えば、
   * みんなが同時にこっそり選ぶゲームで選び終わっていない人がいるなら預かり（ほかの人には選んだ席だけを知らせる）、
   * そうでなければ預かっていた操作とまとめて履歴に足して、みんなにそれぞれの見え方を送る。by は送ってきた人（CPU は -1）
   */
  private apply(s: HubState, g: AnyGameRules, seat: number, action: unknown, by: MemberId | -1): Applied {
    const cur = s.match!;
    const base = this.replayed(cur)!;
    const all = this.withHeld(s, g, base.state, () => true);
    if (!all) {
      // 預かっていた操作が使えない（ルールが変わったなど）：捨てて、みんなに送り直す
      s.held = noHeld();
      for (const m of this.io.online()) this.sendSync(s, m);
      return { ok: false, reason: "もう一度操作してください" };
    }
    let r: ReturnType<AnyGameRules["applyAction"]>;
    try {
      r = g.applyAction(all.state, action, seat);
    } catch {
      return { ok: false, reason: "その操作はできません" };
    }
    if (!r.ok) return r;
    const entry: LogEntry = { kind: "action", player: seat, action };
    const held = this.heldOf(s);

    if (g.secretChoices?.(r.state)) {
      // まだ選んでいない人がいる：預かって、選んだ人には自分の見え方を、ほかの人には選んだ席だけを知らせる
      s.held = { id: cur.id, entries: [...held, { by, entry }] };
      const seats = this.heldSeats(s);
      for (const m of this.io.online()) {
        const view = m === by ? this.viewFor(s, m) : null;
        this.io.send(m, view ? { t: "step", match: view } : { t: "held", id: cur.id, seats });
      }
      return { ok: true };
    }

    // 配る（預かっていた操作があれば、それもまとめて）
    const entries = [...held.map((h) => h.entry), entry];
    const len = cur.session.log.length + entries.length;
    s.match = { ...cur, session: { ...cur.session, log: [...cur.session.log, ...entries] } };
    s.held = noHeld();
    this.cache = { id: cur.id, len, state: r.state, result: g.getResult(r.state) };
    let quiet: boolean;
    try {
      quiet = held.length === 0 && !!g.quietAction?.(action);
    } catch {
      quiet = false;
    }
    this.sendStep(s, { cpu: by === -1 || undefined, quiet: quiet || undefined });
    return { ok: true };
  }

  /**
   * CPU の番が続くかぎり、CPU が指す。CPU が見るのは、配った履歴とその CPU が選んで預けた操作だけ
   * （ほかの人が選んで預けたものは見ない）。手の揺らぎは、ゲームの種と手数から決める
   */
  private runCpu(s: HubState, g: AnyGameRules) {
    if (!g.cpuAction) return;
    // 時間が流れ続けるゲームは、CPU の席が1手ずつだけ（番が終わらないので、続けると CPU だけで進んでしまう）
    const done: number[] = [];
    for (let i = 0; i < CPU_STEPS_MAX; i++) {
      const cur = s.match;
      const base = cur && this.replayed(cur);
      if (!cur || !base || base.result) return;
      const cpus = cpuSeatsOf(cur, playerCount(cur.session)).filter((p) => !done.includes(p));
      if (cpus.length === 0) return;
      const all = this.withHeld(s, g, base.state, () => true);
      if (!all) return;
      let turn: number;
      try {
        turn = g.getActors ? (g.getActors(all.state).find((p) => cpus.includes(p)) ?? -1) : g.getTurn(all.state);
      } catch {
        return;
      }
      if (!cpus.includes(turn)) return;
      if (g.realtime) done.push(turn);
      const own = this.withHeld(s, g, base.state, (h) => h.by === -1 && h.entry.player === turn);
      if (!own) return;
      const seed = mixSeed(cur.session.seed, cur.session.log.length + this.heldOf(s).length);
      let action: unknown;
      try {
        action = g.cpuAction(own.state, turn, g.getActors ? mixSeed(seed, turn) : seed, cleanCpuLevel(cur.session.cpuLevel));
      } catch {
        return;
      }
      // 時計は人のスマホが進める（CPU も進めると、速く進みすぎる）
      if (g.realtime && g.quietAction?.(action)) continue;
      if (!this.apply(s, g, turn, action, -1).ok) return;
    }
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
    if (s.votes.id !== cur.id || !this.replayed(cur)?.result) return;
    if (!againReady(cur, online, s.votes.members)) return;
    const g = this.rules(cur);
    // CPU の数と強さも前のゲームと同じにする（人が増えたら、席の数の範囲に収まるように減る）
    if (g) this.startMatch(s, g, cur.session.options, cpuSeatsOf(cur, playerCount(cur.session)).length, cur.session.cpuLevel);
  }

  /**
   * 今部屋にいる人でゲームを始めて、みんなに知らせる（CPU が先なら、CPU が指す）。cpus は入れる CPU の数（席の数を選べるゲームだけ）、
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
    // ゲームの id は種とは別の乱数（スマホに送るのは id だけ）
    let id = this.io.newSeed();
    if (id === s.match?.id) id = (id + 1) % 0x7fffffff;
    const match: Match = { id, session, seats, colors };
    // 開始オプションがおかしくて始められないゲームは始めない
    const prev = this.cache;
    if (!this.replayed(match)) {
      this.cache = prev;
      return;
    }
    this.endMatch(s);
    s.match = match;
    this.lastAct.clear();
    for (const m of roster) {
      const view = this.viewFor(s, m);
      if (view) this.io.send(m, restart ? { t: "start", match: view, ...restart } : { t: "start", match: view });
    }
    this.runCpu(s, g);
  }

  /** ゲームを終えて、ゲーム選択の状態にする（「準備OK」「もう一度」はやり直し） */
  private endMatch(s: HubState) {
    s.match = null;
    s.held = noHeld();
    s.acks = [];
    s.ready = { key: "", members: [] };
    s.votes = { id: -1, members: [] };
  }

  /** 見た目の一覧の、member までの抜けている所を null でうめる（JSON で送るため） */
  private fillLooks(s: HubState, member: MemberId) {
    for (let i = 0; i <= member || i < s.looks.length; i++) s.looks[i] ??= null;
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
  if (x.votes && typeof x.votes.id === "number" && Array.isArray(x.votes.members)) {
    s.votes = { id: x.votes.id, members: x.votes.members.filter(isMember) };
  }
  if (x.held && typeof x.held.id === "number" && Array.isArray(x.held.entries)) {
    const entries: Held["entries"] = [];
    for (const h of x.held.entries) {
      const entry = cleanEntry(h?.entry);
      if (entry && (isMember(h?.by) || h?.by === -1)) entries.push({ by: h.by, entry });
    }
    s.held = { id: x.held.id, entries };
  }
  if (Array.isArray(x.names)) s.names = x.names.map(cleanName);
  if (Array.isArray(x.colors)) s.colors = x.colors.map((c) => (isColor(c) ? c : -1));
  s.looks = cleanLooks(x.looks);
  if (Array.isArray(x.acks)) s.acks = x.acks.map((n) => (isActNumber(n) ? n : 0));
  return s;
}

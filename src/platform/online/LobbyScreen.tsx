/**
 * 部屋の画面（OnlinePlay.tsx）のゲーム選択：その1 ゲームの一覧、その2 選んだゲームの説明と設定（「準備OK」「始める」）。
 * 通信や部屋の決まりは OnlinePlay が受け持ち、ここは画面と、押したときに OnlinePlay へ伝えることだけ
 */
import type { ReactNode } from "react";
import type { MemberId } from "../../shared/room-protocol";
import { categoriesInUse, findGame, GAMES, gamesOf } from "../registry";
import type { AnyGameModule, GameCategory } from "../types";
import { GameGuide } from "../ui/GameGuide";
import { GameList, GameSettings, MembersBox, MemberStates } from "./GameSelect";
import type { ReadyState } from "./sync";
import { cleanMembers, cpuChoices, fitsPlayers, lobbyKey, playersNote, playersRange, seatCountFor, type HostSeatChoice, type Lobby } from "./sync";

export function LobbyScreen(p: {
  /** 部屋コード */
  code: string;
  lobby: Lobby;
  /** ゲーム選択を変えた（みんなに知らせる） */
  onChange: (l: Lobby) => void;
  labelsOf: (game: AnyGameModule) => string[];
  /** 今部屋でつながっている人（自分を含む） */
  roster: MemberId[];
  me: MemberId;
  online: boolean;
  /** 一度でもつながったか（つなぎ直している間の文を出すか） */
  everConnected: boolean;
  /** つなぎ直している間に出す文 */
  reconnecting: string | null;
  message: { text: string; info?: boolean } | null;
  ready: ReadyState;
  /** 自分が「準備OK」を押した（members は押した人の一覧。自分を含む） */
  onReady: (key: string, members: MemberId[]) => void;
  /** 一人のとき：すぐ始める */
  onStartAlone: (game: AnyGameModule) => void;
  /** 見ているゲームの種類（自分の画面だけ） */
  category: GameCategory;
  onCategory: (c: GameCategory) => void;
  /** 見ている画面：ゲームの一覧／選んだゲームの説明と設定 */
  pickView: "list" | "detail";
  onPickView: (v: "list" | "detail") => void;
  myName: string;
  memberColors: number[];
  nameOf: (m: MemberId) => string;
  colorOf: (m: MemberId) => number;
  /** 自分の名前・色を変えた */
  onUpdateMe: (name: string, color: number) => void;
  /** 名前を入れ終わった */
  onNameDone: () => void;
  menuBar: (forward?: ReactNode) => ReactNode;
  stampPicker: (when: "start" | "end") => ReactNode;
  stampBadge: (m: MemberId) => ReactNode;
}) {
  const { lobby, roster, me, online, everConnected, reconnecting, message, ready, nameOf, colorOf, menuBar } = p;
  const lobbyGame = findGame(lobby.gameId) ?? GAMES[0];
  const labels = p.labelsOf(lobbyGame);
  const count = roster.length;
  const fits = fitsPlayers(lobbyGame, count);
  const cpuList = fits ? cpuChoices(lobbyGame, count) : [];
  const seatCount = seatCountFor(lobbyGame, count, lobby.cpus);
  // 自分の席を選べるのは、2席のゲームを2人（または1人と CPU）で遊ぶとき
  // （名前を呼び名にするゲームは、席を選んでも呼び名が変わらないので選ばない）
  const canPickSeat = fits && seatCount === 2 && count <= 2 && !lobbyGame.usesNames;
  const change = p.onChange;
  // 「自分が○○」を、部屋にいる人のうち番号の小さい人を基準にした席に直す（2人までのときだけ使う。assignSeats と同じ基準）
  const iAmFirst = roster.length === 0 || roster[0] === me;
  const pickMySeat = (mySeat: number | "random"): HostSeatChoice =>
    mySeat === "random" ? "random" : ((iAmFirst ? mySeat : 1 - mySeat) as 0 | 1);
  const mySeatChoice = lobby.hostSeat === "random" ? "random" : iAmFirst ? lobby.hostSeat : 1 - lobby.hostSeat;

  // 「準備OK」：みんなが押したら部屋のサーバーが始める（一人のときは押すとすぐ始まる）
  const key = lobbyKey(lobby);
  const readyMembers = ready.key === key ? ready.members : [];
  const isReady = (m: MemberId) => readyMembers.includes(m);
  const iAmReady = isReady(me);
  const readyCount = roster.filter(isReady).length;
  const start = () => {
    if (!fits || !online) return;
    // ボタンを押したときにしかできない準備（センサーの許可など）。ゲームの画面では準備のボタンを押さない
    void lobbyGame.prepare?.();
    if (count <= 1) {
      p.onStartAlone(lobbyGame);
      return;
    }
    if (iAmReady) return;
    p.onReady(key, cleanMembers([...readyMembers, me]));
  };
  const myColor = colorOf(me);
  const pick = (g: AnyGameModule) => {
    if (g.id !== lobby.gameId)
      change({ gameId: g.id, options: g.defaultOptions, hostSeat: lobby.hostSeat, ...(lobby.cpuLevel !== undefined && { cpuLevel: lobby.cpuLevel }) });
  };
  // 種類の中は、ゲーム一覧（registry.ts）の順
  const shownGames = gamesOf(p.category);
  const tabs = categoriesInUse();

  // 上の枠（ゲームの一覧だけ）：自分の名前と色、その下に「部屋にいる人」
  const members = (
    <MembersBox
      code={p.code}
      online={online}
      me={me}
      myName={p.myName}
      myColor={myColor}
      roster={roster}
      memberColors={p.memberColors}
      nameOf={nameOf}
      colorOf={colorOf}
      isReady={isReady}
      onName={(name) => p.onUpdateMe(name, myColor)}
      onNameDone={p.onNameDone}
      onColor={(c) => p.onUpdateMe(p.myName, c)}
      offlineText={everConnected && reconnecting ? reconnecting : "部屋の人とつないでいます…"}
    />
  );

  // ゲーム選択その1：ゲームの一覧（種類のタブで切りかえる。ゲームを押すとえらび、下に名前と説明。「次へ」でそのゲームの画面へ）
  if (p.pickView === "list") {
    return (
      <section className="play lobby">
        {members}
        <GameList tabs={tabs} category={p.category} onCategory={p.onCategory} games={shownGames} selected={lobbyGame} onPick={pick} />
        {/* 進むボタンは、ゲームの画面の「始める」と同じく、下のメニューの右 */}
        {menuBar(
          <button type="button" className="btn btn-primary menu-forward" onClick={() => p.onPickView("detail")}>
            次へ
          </button>,
        )}
      </section>
    );
  }

  // ゲーム選択その2：選んだゲームの説明と設定。一番下に「始める」
  // CPU が入るとき（人が席の数より少ないとき）は、CPU の強さを選べる
  const hasCpu = fits && !!lobbyGame.cpuAction && count < seatCount;
  return (
    <section className="play lobby">
      <div className="lobby-body">
        <GameGuide key={lobbyGame.id} game={lobbyGame} note={playersNote(lobbyGame)} />
        <GameSettings
          game={lobbyGame}
          labels={labels}
          myName={nameOf(me)}
          seat={canPickSeat ? { value: mySeatChoice, onChange: (s) => change({ ...lobby, hostSeat: pickMySeat(s) }) } : undefined}
          cpuList={cpuList}
          cpus={seatCount - count}
          onCpus={(n) => change({ ...lobby, cpus: n })}
          cpuLevel={hasCpu ? { value: lobby.cpuLevel, onChange: (v) => change({ ...lobby, cpuLevel: v }) } : undefined}
          options={fits ? { value: lobby.options, onChange: (o) => change({ ...lobby, options: o }), players: count } : undefined}
        />
        {fits && count < seatCount && cpuList.length === 0 && <p className="online-text">CPU と対戦します</p>}
        {fits && seatCount > 2 && (
          <p className="online-text">{lobbyGame.seatLabel ?? "席"}は、始めるときにランダムで決まります</p>
        )}
      </div>
      {/* 2人以上：「準備OK」を押した人（1人1行。届いたスタンプも）と、スタンプのボタン。結果の欄と同じ形 */}
      {online && count >= 2 && fits && (
        <div className="lobby-ready" role="region" aria-label="準備">
          <MemberStates label="準備OKの人" members={roster} yes={isReady} yesText="準備OK" nameOf={nameOf} colorOf={colorOf} badge={p.stampBadge} />
          <p className="again-note">みんなが「準備OK」を押すと始まります</p>
          {p.stampPicker("start")}
        </div>
      )}
      {(!fits || (everConnected && reconnecting) || message) && (
        <div className="lobby-start-bar">
          {!fits && (
            <p className="setup-error">
              {lobbyGame.name}は{playersRange(lobbyGame)}のゲームです（今は{count}人）
            </p>
          )}
          {everConnected && reconnecting && <p className="online-text">{reconnecting}</p>}
          {message && <p className="online-text">{message.text}</p>}
        </div>
      )}
      {menuBar(
        <button className="btn btn-primary menu-forward" onClick={start} disabled={!online || !fits || count < 1 || iAmReady}>
          {!online || count < 1 ? (
            "つないでいます…"
          ) : count <= 1 ? (
            "始める"
          ) : (
            /* 押す前と後の文字を重ねて置き、広い方の幅にそろえる（押してもボタンの大きさが変わらない） */
            <span className="again-label">
              <span className={iAmReady ? "is-off" : ""}>準備OK</span>
              <span className={iAmReady ? "" : "is-off"}>{`待っています ${readyCount}/${count}`}</span>
            </span>
          )}
        </button>,
      )}
    </section>
  );
}

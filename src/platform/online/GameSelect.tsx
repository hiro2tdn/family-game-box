/**
 * ゲーム選択の画面（docs/spec/screens.md の 2.7）の部品：名前と色・部屋にいる人、ゲームの一覧、ゲームの設定、準備OKの欄。
 * どれも見た目だけで、選んだものを伝えたり始めたりするのは OnlinePlay.tsx
 */
import type { ReactNode } from "react";
import type { MemberId } from "../../shared/room-protocol";
import { cleanCpuLevel, GROUPS, type CATEGORIES, CPU_LEVEL_NAMES, CPU_LEVELS, type AnyGameModule, type CpuLevel, type GameCategory } from "../types";
import { ChoiceGroup } from "../ui/ChoiceGroup";
import { dotStyle, InviteButton } from "./parts";
import { COLOR_NAMES, DEFAULT_NAMES, NAME_MAX, nameWarning, playersNote, playersRange } from "./sync";

/** 選ばれている種類のタブが、横にスクロールしても見えるようにする */
const scrollTabIntoView = (el: HTMLButtonElement | null) => el?.scrollIntoView({ block: "nearest", inline: "nearest" });

/**
 * 上の枠（ゲームの一覧だけ。ゲームのページには出さない）：自分の名前と色、その下に「部屋にいる人」
 * （自分も含めてみんな。見出しの右に招待のボタン）
 */
export function MembersBox(p: {
  /** 部屋コード（招待で送る） */
  code: string;
  online: boolean;
  me: MemberId;
  myName: string;
  myColor: number;
  roster: MemberId[];
  /** 部屋にいる人の色（決まっていない人は -1） */
  memberColors: number[];
  nameOf: (m: MemberId) => string;
  colorOf: (m: MemberId) => number;
  isReady: (m: MemberId) => boolean;
  onName: (name: string) => void;
  onNameDone: () => void;
  onColor: (color: number) => void;
  /** つながっていないときに出す文 */
  offlineText: string;
}) {
  // 自分の色を選ぶ段（押して開く必要はない。ほかの人が使っている色は、その人の名前の1文字目を出して選べなくする）
  const colorChoices = (
    <div className="color-choices" role="group" aria-label="自分の色">
      {COLOR_NAMES.map((name, c) => {
        // 部屋のほかの人が使っている色（つなぎ直している間も、選べないままにする）
        const owner = p.memberColors.findIndex((x, m) => m !== p.me && x === c);
        const by = owner >= 0 ? owner : undefined;
        return (
          <button
            key={c}
            type="button"
            className={"color-choice" + (c === p.myColor ? " is-selected" : "")}
            style={dotStyle(c)}
            disabled={by !== undefined}
            aria-pressed={c === p.myColor}
            aria-label={by !== undefined ? `${name}（${p.nameOf(by)}）` : name}
            onClick={() => p.onColor(c)}
          >
            {by !== undefined ? [...p.nameOf(by)][0] : ""}
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="lobby-members">
      {p.online && (
        <div className="lobby-section lobby-me">
          <div className="lobby-me-row">
            <span className="lobby-label">名前と色</span>
            <input
              className="name-input"
              type="text"
              aria-label="名前"
              value={p.myName}
              maxLength={NAME_MAX * 2}
              placeholder={DEFAULT_NAMES[p.me % DEFAULT_NAMES.length]}
              onChange={(e) => p.onName(e.target.value)}
              onBlur={p.onNameDone}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              enterKeyHint="done"
              autoComplete="nickname"
              aria-invalid={nameWarning(p.myName) ? true : undefined}
            />
          </div>
          {nameWarning(p.myName) && (
            <p className="setup-note name-warn" role="alert">
              {nameWarning(p.myName)}
            </p>
          )}
          {colorChoices}
        </div>
      )}
      <div className="lobby-section lobby-who">
        <div className="lobby-who-head">
          <p className="lobby-label">
            部屋にいる人{p.online ? `（${p.roster.length}人）` : ""}
          </p>
          <span className="lobby-room-code" aria-label="部屋コード">
            {p.code}
          </span>
          <InviteButton code={p.code} />
        </div>
        {p.online ? (
          <ul className="member-list member-chips" aria-label="部屋にいる人">
            {p.roster.map((m) => (
              <li key={m} className={"member-chip" + (m === p.me ? " is-me" : "")} title={p.isReady(m) ? "準備OK" : undefined}>
                <span className={"member-dot" + (p.isReady(m) ? " is-ready" : "")} style={dotStyle(p.colorOf(m))} aria-hidden>
                  <svg viewBox="0 0 12 12">
                    <path d="M2.5 6.3 L5 8.6 L9.6 3.6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className="member-chip-name">{p.nameOf(m)}</span>
                {m === p.me && <small>自分</small>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="online-text">{p.offlineText}</p>
        )}
      </div>
    </div>
  );
}

/** ゲームの一覧（グループのタブと、オリジナルの中は種類のタブで切りかえる。ゲームを押すと選び、下に名前と説明） */
export function GameList(p: {
  tabs: readonly (typeof CATEGORIES)[number][];
  category: GameCategory;
  onCategory: (c: GameCategory) => void;
  games: readonly AnyGameModule[];
  selected: AnyGameModule;
  onPick: (g: AnyGameModule) => void;
}) {
  const group = p.tabs.find((c) => c.id === p.category)?.group;
  const groups = GROUPS.filter((g) => p.tabs.some((c) => c.group === g.id));
  // グループの中の種類（2つ以上あるときだけ、下にもう1列のタブ）
  const subTabs = p.tabs.filter((c) => c.group === group);
  return (
    <>
      <div className="cat-nav" role="group" aria-label="ゲームの種類">
        <div className="group-tabs">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={"cat-tab group-tab" + (group === g.id ? " is-selected" : "")}
              aria-pressed={group === g.id}
              onClick={() => {
                // 別のグループに移るときは、そのグループの最初の種類
                if (group !== g.id) p.onCategory(p.tabs.find((c) => c.group === g.id)!.id);
              }}
            >
              {g.name}
            </button>
          ))}
        </div>
        {subTabs.length > 1 && (
          <div className="cat-tabs">
            {subTabs.map((c) => (
              <button
                key={c.id}
                type="button"
                className={"cat-tab" + (p.category === c.id ? " is-selected" : "")}
                aria-pressed={p.category === c.id}
                ref={p.category === c.id ? scrollTabIntoView : undefined}
                onClick={() => p.onCategory(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="lobby-body lobby-games" key={p.category}>
        <div className="game-tiles" role="group" aria-label="ゲーム">
          {p.games.map((g) => (
            <button
              key={g.id}
              type="button"
              className={"game-tile" + (g.id === p.selected.id ? " is-selected" : "")}
              aria-pressed={g.id === p.selected.id}
              onClick={() => p.onPick(g)}
            >
              <span className="game-tile-name">{g.name}</span>
              <span className="game-tile-note">{playersRange(g)}</span>
            </button>
          ))}
        </div>
      </div>
      {/* 選んでいるゲーム：名前と人数を1行に、その下に説明 */}
      <div className="lobby-dock">
        <p className="lobby-dock-label">
          <strong>{p.selected.name}</strong>
          <small>{playersNote(p.selected)}</small>
        </p>
        <p className="lobby-dock-desc">{p.selected.description}</p>
      </div>
    </>
  );
}

/** ゲームのページの「このゲームの設定」：自分の席・CPU の数と強さ・ゲームごとの設定（選べるものがなければ出さない） */
export function GameSettings(p: {
  game: AnyGameModule;
  /** 席の呼び名 */
  labels: string[];
  myName: string;
  /** 自分の席を選べるときの、今の選択 */
  seat?: { value: number | "random"; onChange: (s: number | "random") => void };
  /** 選べる CPU の数（選べなければ []） */
  cpuList: number[];
  cpus: number;
  onCpus: (n: number) => void;
  /** CPU の強さを選べるときの、今の選択 */
  cpuLevel?: { value: CpuLevel | undefined; onChange: (v: CpuLevel) => void };
  /** ゲームごとの設定（遊べる人数のときだけ） */
  options?: { value: unknown; onChange: (o: unknown) => void; players: number };
}) {
  const Editor = p.game.OptionsEditor;
  if (!p.seat && p.cpuList.length === 0 && !p.cpuLevel && !(Editor && p.options)) return null;
  return (
    <div className="lobby-settings">
      <h2 className="setup-heading">このゲームの設定</h2>
      {p.seat && (
        <ChoiceGroup<number | "random">
          legend={`${p.myName}の${p.game.seatLabel ?? "チーム"}`}
          choices={([0, 1, "random"] as const).map((s) => ({ value: s, label: s === "random" ? "ランダム" : p.labels[s] }))}
          value={p.seat.value}
          onChange={p.seat.onChange}
        />
      )}
      {p.cpuList.length > 0 && (
        <ChoiceGroup<number>
          legend="CPU"
          choices={p.cpuList.map((n) => ({ value: n, label: n === 0 ? "なし" : `${n}人` }))}
          value={p.cpus}
          onChange={p.onCpus}
        />
      )}
      {p.cpuLevel && (
        <ChoiceGroup<CpuLevel>
          legend="CPU の強さ"
          choices={CPU_LEVELS.map((v) => ({ value: v, label: CPU_LEVEL_NAMES[v] }))}
          value={cleanCpuLevel(p.cpuLevel.value)}
          onChange={p.cpuLevel.onChange}
        />
      )}
      {Editor && p.options && <Editor options={p.options.value} onChange={p.options.onChange} playerLabels={p.labels} players={p.options.players} />}
    </div>
  );
}

/**
 * 人の並び（1人1行。色の丸・名前・状態・届いたスタンプ）。ゲームのページの「準備OK」と、結果の「もう一度」で使う。
 * extra は人のあとに足す行（結果の CPU の席）
 */
export function MemberStates(p: {
  label: string;
  members: MemberId[];
  yes: (m: MemberId) => boolean;
  yesText: string;
  nameOf: (m: MemberId) => string;
  colorOf: (m: MemberId) => number;
  badge: (m: MemberId) => ReactNode;
  extra?: ReactNode;
}) {
  return (
    <ul className="again-list" aria-label={p.label}>
      {p.members.map((m) => {
        const yes = p.yes(m);
        return (
          <li key={m} className={yes ? "is-yes" : ""}>
            <span className="member-dot" style={dotStyle(p.colorOf(m))} aria-hidden />
            <span className="again-name">{p.nameOf(m)}</span>
            <span className="again-state">{yes ? p.yesText : "まだ"}</span>
            {p.badge(m)}
          </li>
        );
      })}
      {p.extra}
    </ul>
  );
}

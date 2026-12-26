/**
 * ゲーム選択の画面（docs/spec/screens.md の 2.7）の部品：名前と色・部屋にいる人、ゲームの一覧、ゲームの設定、準備OKの欄。
 * どれも見た目だけで、選んだものを伝えたり始めたりするのは OnlinePlay.tsx
 */
import type { ReactNode } from "react";
import type { Look } from "../../shared/avatar";
import type { MemberId } from "../../shared/room-protocol";
import { cleanCpuLevel, CPU_LEVEL_NAMES, CPU_LEVELS, type AnyGameModule, type CpuLevel } from "../types";
import { ChoiceGroup } from "../ui/ChoiceGroup";
import { dotStyle, InviteButton, MemberFace } from "./parts";
import { COLOR_NAMES, DEFAULT_NAMES, NAME_MAX, nameWarning, playersNote, playersRange } from "./sync";

/** 選ばれているゲームのボタンが、一覧をスクロールしても見えるようにする（ほかの人が選んだときも） */
const scrollTileIntoView = (el: HTMLButtonElement | null) => el?.scrollIntoView({ block: "nearest", inline: "nearest" });

/** ゲームの画面の絵（public/previews/<id>.webp。scripts/previews.mjs で作る） */
export const previewSrc = (g: AnyGameModule) => `/previews/${g.id}.webp`;

/**
 * 上の枠（ゲームの一覧だけ。ゲームのページには出さない）：自分の見た目・名前・色、その下に「部屋にいる人」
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
  lookOf: (m: MemberId) => Look | null;
  isReady: (m: MemberId) => boolean;
  onName: (name: string) => void;
  onNameDone: () => void;
  onColor: (color: number) => void;
  /** 見た目を作る画面を開く */
  onEditLook: () => void;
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
            <button type="button" className="look-open" onClick={p.onEditLook} aria-label="見た目を変える" title="見た目を変える">
              <MemberFace look={p.lookOf(p.me)} color={p.myColor} />
              <svg className="look-open-pen" viewBox="0 0 12 12" aria-hidden>
                <path d="M1.5 10.5 L2.2 7.8 L8.2 1.8 L10.2 3.8 L4.2 9.8 Z" fill="#fff" />
              </svg>
            </button>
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
                <MemberFace look={p.lookOf(m)} color={p.colorOf(m)} ready={p.isReady(m)} />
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

/** ゲームの一覧（全部のゲームを名前の読みの順に。ゲームを押すと選び、下にゲームの画面の絵と名前と説明） */
export function GameList(p: { games: readonly AnyGameModule[]; selected: AnyGameModule; onPick: (g: AnyGameModule) => void }) {
  return (
    <>
      <div className="lobby-body lobby-games">
        <div className="game-tiles" role="group" aria-label="ゲーム">
          {p.games.map((g) => {
            const on = g.id === p.selected.id;
            return (
              <button
                key={g.id}
                type="button"
                className={"game-tile" + (on ? " is-selected" : "")}
                aria-pressed={on}
                ref={on ? scrollTileIntoView : undefined}
                onClick={() => p.onPick(g)}
              >
                <span className="game-tile-name">{g.name}</span>
                <span className="game-tile-note">{playersRange(g)}</span>
              </button>
            );
          })}
        </div>
      </div>
      {/* 選んでいるゲーム：左にゲームの画面の絵、右に名前と人数、その下に説明 */}
      <div className="lobby-dock">
        <img key={p.selected.id} className="lobby-dock-shot" src={previewSrc(p.selected)} alt="" width={96} height={128} />
        <div className="lobby-dock-text">
          <p className="lobby-dock-label">
            <strong>{p.selected.name}</strong>
            <small>{playersNote(p.selected)}{p.selected.landscape && "・横持ち"}</small>
          </p>
          <p className="lobby-dock-desc">{p.selected.description}</p>
        </div>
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
 * 人の並び（1人1行。顔・名前・状態・届いたスタンプ）。ゲームのページの「準備OK」と、結果の「もう一度」で使う。
 * extra は人のあとに足す行（結果の CPU の席）
 */
export function MemberStates(p: {
  label: string;
  members: MemberId[];
  yes: (m: MemberId) => boolean;
  yesText: string;
  nameOf: (m: MemberId) => string;
  colorOf: (m: MemberId) => number;
  lookOf: (m: MemberId) => Look | null;
  badge: (m: MemberId) => ReactNode;
  extra?: ReactNode;
}) {
  return (
    <ul className="again-list" aria-label={p.label}>
      {p.members.map((m) => {
        const yes = p.yes(m);
        return (
          <li key={m} className={yes ? "is-yes" : ""}>
            <MemberFace look={p.lookOf(m)} color={p.colorOf(m)} small />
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

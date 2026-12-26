/**
 * 部屋の画面（OnlinePlay.tsx）の小さな部品：下のメニュー、スタンプ、招待のボタン、色の丸。
 * どれも見た目だけで、通信や部屋の決まりは OnlinePlay が受け持つ
 */
import type { Look } from "../../shared/avatar";
import type { CSSProperties, ReactNode } from "react";
import { inviteLink } from "../family";
import { Avatar } from "../ui/Avatar";
import { STAMP_ICONS } from "../ui/stamps";
import { isColor, STAMPS, stampsFor } from "./sync";

/** 下のメニューで確かめている操作（部屋を出る／ゲームの途中でやめる／最初からやり直す） */
export type Confirm = "exit" | "quit" | "restart" | null;

/**
 * 下のメニュー。左に「‹」の戻るボタン、右に進むボタン（forward。ゲーム選択の「次へ」「始める」、ゲーム中の「やり直す」、
 * ゲームのあとの「もう一度」）。ゲーム中は真ん中に「？」（遊び方。「やり直す」と押し間違えないよう離す）。
 * 確かめている操作（confirm）があれば、その「はい」「いいえ」に置きかわる
 */
export function MenuBar(p: {
  confirm: Confirm;
  /** ゲームをやめられるとき（「やめる」「やり直す」を確かめられる） */
  canQuit: boolean;
  online: boolean;
  onCancel: () => void;
  onLeave: () => void;
  onQuit: () => void;
  onRestart: () => void;
  back: { label: string; run: () => void; disabled: boolean };
  /** 遊び方の「？」（ゲーム中だけ） */
  guide?: { open: boolean; onToggle: () => void };
  forward?: ReactNode;
}) {
  const ask = (text: string, yes: () => void, disabled = false) => (
    <>
      <span>{text}</span>
      <button className="btn btn-danger btn-small" onClick={yes} disabled={disabled}>はい</button>
      <button className="btn btn-quiet btn-small" onClick={p.onCancel}>いいえ</button>
    </>
  );
  return (
    <div className="play-menu">
      {p.confirm === "exit" && !p.canQuit ? (
        ask("部屋を出る？", p.onLeave)
      ) : p.confirm === "quit" && p.canQuit ? (
        ask("ゲームをやめる？", p.onQuit, !p.online)
      ) : p.confirm === "restart" && p.canQuit ? (
        ask("最初からやり直す？", p.onRestart, !p.online)
      ) : (
        <>
          <button className="btn-text menu-back" onClick={p.back.run} disabled={p.back.disabled}>
            <span aria-hidden="true">‹ </span>
            {p.back.label}
          </button>
          {p.guide && (
            <button
              type="button"
              className="btn-text menu-guide"
              aria-label="遊び方"
              title="遊び方"
              aria-expanded={p.guide.open}
              onClick={p.guide.onToggle}
            >
              ？
            </button>
          )}
          {p.forward}
        </>
      )}
    </div>
  );
}

/** スタンプのボタン（ゲームのページは "start"、結果は "end" のスタンプ。3つずつ2段） */
export function StampPicker({ when, online, onSend }: { when: "start" | "end"; online: boolean; onSend: (stamp: number) => void }) {
  return (
    <div className="stamp-picker" aria-label="スタンプ">
      {stampsFor(when).map((i) => {
        const st = STAMPS[i];
        return (
          <button key={i} className="stamp-btn" onClick={() => onSend(i)} disabled={!online} aria-label={st.text} title={st.text}>
            <img src={STAMP_ICONS[st.icon]} alt="" />
            <span className="stamp-text">{st.text}</span>
          </button>
        );
      })}
    </div>
  );
}

/** 届いたスタンプ（その人の最後のもの。key が変わるたびに、ぽんと出る） */
export interface StampEntry {
  by: number;
  stamp: number;
  key: number;
}

/** その人の最後のスタンプ（絵と言葉）。届くたびにぽんと出るよう、使う側で key={entry.key} を付ける */
export function StampBadge({ entry }: { entry: StampEntry }) {
  const st = STAMPS[entry.stamp];
  return (
    <span className="again-stamp" title={st.text}>
      <img src={STAMP_ICONS[st.icon]} alt="" />
      {st.text}
    </span>
  );
}

/** 色の丸（選べる色 --color0〜7） */
export const dotStyle = (c: number): CSSProperties => (isColor(c) ? { background: `var(--color${c})` } : {});

/** 部屋の人の顔（背景はその人の色）。見た目がまだ届いていない間は、色の丸だけ。ready なら右下に「準備OK」のチェック */
export function MemberFace({ look, color, ready, small }: { look: Look | null; color: number; ready?: boolean; small?: boolean }) {
  return (
    <span className={"member-face" + (small ? " is-small" : "")} aria-hidden>
      {look ? <Avatar look={look} color={isColor(color) ? `var(--color${color})` : "#c9c2a9"} /> : <span className="member-dot" style={dotStyle(color)} />}
      {ready && (
        <svg className="member-face-ready" viewBox="0 0 12 12">
          <path d="M2.5 6.3 L5 8.6 L9.6 3.6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

/** ゲーム中の席の色：席 i の色（--seat{i}）を、その席の人が選んだ色にする。ゲームは席の色を使うだけでよい */
export function seatColorStyle(colors: number[] | undefined): CSSProperties | undefined {
  if (!colors) return undefined;
  const style: Record<string, string> = {};
  colors.forEach((c, i) => {
    if (isColor(c)) style[`--seat${i}`] = `var(--color${c})`;
  });
  return style as CSSProperties;
}

/**
 * 招待：この部屋の招待リンク（/?room=K7M2QX）と部屋コードを送る（受け取った人がリンクを開けば、同じ部屋に入れる）。
 * 共有メニュー、ないブラウザ（パソコンなど）では LINE の送る画面。文・部屋コード・リンクを1つの文にして送る
 */
export function InviteButton({ code }: { code: string }) {
  function send() {
    // 文とリンクは1つの文にまとめて渡す（url を別に渡すと、アプリによっては文が落ちる）
    const text = `ファミリーゲームボックスで遊ぼう！\n部屋コード：${code}\n${inviteLink(code)}`;
    if (typeof navigator.share === "function") {
      navigator.share({ title: "ファミリーゲームボックス", text }).catch(() => undefined);
    } else {
      window.open(`https://line.me/R/msg/text/?${encodeURIComponent(text)}`, "_blank", "noopener");
    }
  }
  return (
    <button className="btn btn-primary btn-small invite-send" onClick={send}>
      送る
    </button>
  );
}

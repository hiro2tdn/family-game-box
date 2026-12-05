import { useState } from "react";
import { COMMENT_MAX, playId, type Rating } from "../../shared/stats";
import { reportRate } from "../stats";

/**
 * 結果の画面の「このゲーム、たのしかった？」。ひとりずつえらぶ（えらび直せる）。
 * 「いまいち」なら、どこがいやだったかをひとこと送れる（なくてもよい）。開発のときに見て、ゲームを直すのに使う
 */
export function RateGame({ roomCode, seed, game, me }: { roomCode: string; seed: number; game: string; me: number }) {
  const id = playId(roomCode, seed);
  // 結果の画面は「画面を見る」で閉じたり開いたりするので、えらんだものはこの画面を開いている間おぼえておく
  const saved = memory.get(id);
  const [rating, setRatingState] = useState<Rating | null>(saved?.rating ?? null);
  const [comment, setComment] = useState(saved?.comment ?? "");
  const [sent, setSentState] = useState(saved?.sent ?? false);
  const setRating = (r: Rating) => {
    setRatingState(r);
    memory.set(id, { rating: r, comment, sent: false });
  };
  const setSent = (v: boolean) => {
    setSentState(v);
    if (rating) memory.set(id, { rating, comment, sent: v });
  };
  const choose = (r: Rating) => {
    setRating(r);
    setSentState(false);
    void reportRate({ id, game, voter: me, rating: r, ...(r === "bad" && comment.trim() ? { comment } : {}) });
  };
  const sendComment = () => {
    if (!comment.trim()) return;
    setSent(true);
    void reportRate({ id, game, voter: me, rating: "bad", comment });
  };
  return (
    <div className="rate" aria-label="このゲームの評価">
      <p className="rate-q">{rating ? "ありがとう！" : "このゲーム、たのしかった？"}</p>
      <div className="rate-choices">
        {RATE_CHOICES.map((c) => (
          <button
            key={c.rating}
            type="button"
            className={"rate-btn" + (rating === c.rating ? " is-on" : "")}
            aria-pressed={rating === c.rating}
            onClick={() => choose(c.rating)}
          >
            <Face mood={c.rating} />
            {c.label}
          </button>
        ))}
      </div>
      {rating === "bad" && (
        <div className="rate-comment">
          {sent ? (
            <p className="rate-thanks">おしえてくれて、ありがとう。なおしてみます</p>
          ) : (
            <>
              <input
                type="text"
                value={comment}
                maxLength={COMMENT_MAX}
                placeholder="どこがいやだった？（なくてもOK）"
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendComment()}
              />
              <button type="button" className="btn btn-small" onClick={sendComment} disabled={!comment.trim()}>
                送る
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** えらんだ評価（1回のゲームの id → えらんだもの） */
const memory = new Map<string, { rating: Rating; comment: string; sent: boolean }>();

const RATE_CHOICES: { rating: Rating; label: string }[] = [
  { rating: "good", label: "たのしかった" },
  { rating: "ok", label: "ふつう" },
  { rating: "bad", label: "いまいち" },
];

/** 顔の絵（にこにこ・ふつう・しょんぼり） */
function Face({ mood }: { mood: Rating }) {
  const fill = mood === "good" ? "#ffd166" : mood === "ok" ? "#f3e3b5" : "#c9d6ea";
  const mouth =
    mood === "good" ? "M10 19 Q16 25 22 19" : mood === "ok" ? "M11 20 L21 20" : "M11 22 Q16 17 21 22";
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill={fill} stroke="#26324f" strokeWidth="2" />
      <circle cx="11.5" cy="13" r="1.8" fill="#26324f" />
      <circle cx="20.5" cy="13" r="1.8" fill="#26324f" />
      <path d={mouth} fill="none" stroke="#26324f" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

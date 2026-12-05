import { useEffect } from "react";
import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { quizPlay } from "../../platform/ui/QuizPlay";
import { questionsOf, rules, TIME, type ToneQ } from "./rules";

let ctx: AudioContext | null = null;
/** 2つの音を順に鳴らす */
function playPair(q: ToneQ) {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    [q.a, q.b].forEach((f, k) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      const t0 = ctx!.currentTime + 0.05 + k * 0.6;
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.3, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
      o.connect(g).connect(ctx!.destination);
      o.start(t0);
      o.stop(t0 + 0.5);
    });
  } catch {
    // 音が出せない端末では何もしない
  }
}
function Prompt({ q }: { q: ToneQ }) {
  useEffect(() => playPair(q), [q]);
  return (
    <button type="button" className="kit-btn" onClick={() => playPair(q)}>
      もう一回きく
    </button>
  );
}

const Play = quizPlay({
  time: TIME,
  questionsOf,
  view: (q, i) => ({
    prompt: (
      <>
        <span>高いのはどっち？</span>
        <Prompt key={i} q={q} />
      </>
    ),
    choices: [
      { key: "a", ok: q.a > q.b, label: "1つめ" },
      { key: "b", ok: q.b > q.a, label: "2つめ" },
    ],
  }),
});
export const tone = challengeGame(rules, Play);

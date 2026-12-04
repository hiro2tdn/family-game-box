// Web Audio で生成する簡易効果音（音声ファイルは持たない。BGM なし）
let ctx: AudioContext | null = null;

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.12) {
  try {
    ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + start;
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  } catch {
    /* 音が鳴らなくても遊べるので無視 */
  }
}

export const sound = {
  move: () => tone(520, 0, 0.09, "triangle"),
  end: () => {
    tone(523, 0, 0.18, "sine");
    tone(659, 0.16, 0.18, "sine");
    tone(784, 0.32, 0.3, "sine");
  },
  error: () => tone(160, 0, 0.15, "square", 0.06),
};

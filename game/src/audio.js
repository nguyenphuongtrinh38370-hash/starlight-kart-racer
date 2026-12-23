// Synthesized sounds only — WebAudio, no audio files, no network.
let ctx = null;
let muted = false;
let engineOsc = null, engineGain = null;

export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  if (engineGain) engineGain.gain.value = muted ? 0 : 0.035;
  return muted;
}

export function ensureAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.15, when = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

export function beep(final = false) { tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12); }
export function pickup() { tone(660, 0.09, 'sine', 0.16); tone(990, 0.14, 'sine', 0.16, 0.08); }
export function boostSfx() { tone(220, 0.5, 'sawtooth', 0.10, 0, 880); }
export function spinSfx() { tone(500, 0.6, 'sawtooth', 0.12, 0, 90); }
export function bumpSfx() { tone(140, 0.12, 'triangle', 0.14); }
export function starSfx() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'sine', 0.14, i * 0.07)); }
export function winSfx() {
  [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'triangle', 0.16, i * 0.13));
}

export function startEngine() {
  if (!ctx || engineOsc) return;
  engineOsc = ctx.createOscillator();
  engineGain = ctx.createGain();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  engineGain.gain.value = muted ? 0 : 0.035;
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass'; filt.frequency.value = 420;
  engineOsc.connect(filt); filt.connect(engineGain); engineGain.connect(ctx.destination);
  engineOsc.start();
}
export function setEngine(speedRatio) {
  if (engineOsc && ctx) engineOsc.frequency.setTargetAtTime(55 + speedRatio * 130, ctx.currentTime, 0.08);
}
export function stopEngine() {
  if (engineOsc) { try { engineOsc.stop(); } catch {} engineOsc = null; engineGain = null; }
}

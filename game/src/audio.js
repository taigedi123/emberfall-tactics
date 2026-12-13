// Tiny WebAudio synth: no audio files, every sound is a few oscillators.
// Created lazily on the first user gesture so browsers never block it.

let ctx = null;
function ensure() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  const ac = ensure(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(300, 0.12, 'triangle', 0.04, 420),
  swing: () => tone(900, 0.14, 'sawtooth', 0.035, 220),
  hit: () => { tone(160, 0.16, 'square', 0.07, 70); tone(80, 0.2, 'sine', 0.09, 45); },
  crit: () => { tone(1200, 0.2, 'sawtooth', 0.06, 300); tone(180, 0.25, 'square', 0.08, 60, 0.03); },
  miss: () => tone(500, 0.18, 'sine', 0.04, 900),
  heal: () => { tone(523, 0.18, 'sine', 0.05); tone(784, 0.24, 'sine', 0.05, null, 0.1); },
  nova: () => { tone(120, 0.45, 'sawtooth', 0.09, 40); tone(700, 0.3, 'triangle', 0.05, 1400); },
  death: () => tone(320, 0.5, 'triangle', 0.07, 60),
  turn: () => { tone(440, 0.12, 'triangle', 0.05); tone(587, 0.16, 'triangle', 0.05, null, 0.11); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.07, null, i * 0.14)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.07, null, i * 0.16)),
};

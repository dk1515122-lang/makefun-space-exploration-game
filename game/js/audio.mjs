// audio.mjs — the ship's sounds, all synthesized with WebAudio. No audio
// files are shipped; every beep is an oscillator started in code.
export function createAudio() {
  return { ctx: null, muted: false };
}

function ensureContext(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  }
  const AudioContextClass = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || null;
  if (!AudioContextClass) return null;
  audio.ctx = new AudioContextClass();
  return audio.ctx;
}

function tone(audio, frequency, duration, type, gainValue, slideTo) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(frequency, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
  gain.gain.setValueAtTime(gainValue || 0.08, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration + 0.02);
}

export function playScanPing(audio) {
  tone(audio, 880, 0.5, 'sine', 0.07, 1760);
}

export function playDiscoveryChime(audio) {
  tone(audio, 523, 0.18, 'triangle', 0.09);
  setTimeout(() => tone(audio, 659, 0.18, 'triangle', 0.09), 110);
  setTimeout(() => tone(audio, 784, 0.35, 'triangle', 0.1), 220);
}

export function playBumpThud(audio) {
  tone(audio, 120, 0.25, 'square', 0.07, 60);
}

export function playDockClunk(audio) {
  tone(audio, 220, 0.15, 'triangle', 0.08, 110);
}

export function playVictoryFanfare(audio) {
  const notes = [523, 659, 784, 1047];
  notes.forEach((note, i) => {
    setTimeout(() => tone(audio, note, 0.4, 'triangle', 0.09), i * 140);
  });
}

export function playDefeatDrone(audio) {
  tone(audio, 220, 1.2, 'sawtooth', 0.05, 55);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  return audio.muted;
}

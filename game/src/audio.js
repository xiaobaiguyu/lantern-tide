// audio.js — every sound is synthesised with WebAudio: water, plops, the bite
// bell, a singing line under tension, coins at the market, and a slow plucked
// pentatonic loop that follows the time of day. No audio files, no network.

let ctx = null;
let master = null;
let musicTimer = 0;
let noteIndex = 0;
let lineOsc = null;
let lineGain = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  startWaves();
}

function noiseBuffer(seconds) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function startWaves() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0.05;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain).connect(gain.gain);
  src.connect(filter).connect(gain).connect(master);
  src.start();
  lfo.start();
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function splash(vol = 0.25, dur = 0.35, cutoff = 1400) {
  if (!ctx) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(dur + 0.1);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(cutoff, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(cutoff * 0.35, ctx.currentTime + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start();
}

export const sfx = {
  castWhoosh() { splash(0.10, 0.45, 2400); },
  plop() { tone(420, 0.16, 'sine', 0.22, 110); splash(0.14, 0.22, 900); },
  nibble() { tone(880, 0.07, 'sine', 0.07); },
  bite() { tone(1318, 0.28, 'triangle', 0.3); tone(1975, 0.34, 'sine', 0.2, null, 0.05); splash(0.2, 0.3, 1100); },
  hook() { tone(660, 0.12, 'triangle', 0.22, 990); splash(0.26, 0.4, 1300); },
  perfect() { [1318, 1760, 2349].forEach((f, i) => tone(f, 0.32, 'triangle', 0.16, null, i * 0.06)); },
  reelClick() { tone(2100 + Math.random() * 500, 0.03, 'square', 0.035); },
  surge() { splash(0.3, 0.5, 800); tone(196, 0.4, 'sawtooth', 0.05, 147); },
  snap() { tone(1800, 0.2, 'square', 0.14, 300); splash(0.18, 0.3, 1000); },
  escape() { tone(520, 0.4, 'sine', 0.16, 240); splash(0.2, 0.45, 700); },
  land() { splash(0.34, 0.55, 900); tone(523, 0.3, 'triangle', 0.2); tone(784, 0.42, 'triangle', 0.2, null, 0.1); },
  rare() { [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.5, 'sine', 0.18, null, i * 0.11)); },
  coin() { tone(1568, 0.1, 'square', 0.07); tone(2093, 0.22, 'square', 0.07, null, 0.07); },
  buy() { sfx.coin(); tone(1046, 0.3, 'triangle', 0.16, null, 0.12); },
  denied() { tone(220, 0.18, 'square', 0.08); tone(185, 0.24, 'square', 0.08, null, 0.12); },
  page() { splash(0.05, 0.16, 3000); },
  quest() { [784, 988, 1175].forEach((f, i) => tone(f, 0.35, 'triangle', 0.16, null, i * 0.09)); },
};

// The line literally sings: pitch climbs with tension while you reel.
export function setLineTension(tension, active) {
  if (!ctx) return;
  if (active && !lineOsc) {
    lineOsc = ctx.createOscillator();
    lineOsc.type = 'triangle';
    lineGain = ctx.createGain();
    lineGain.gain.value = 0;
    lineOsc.connect(lineGain).connect(master);
    lineOsc.start();
  }
  if (!lineOsc) return;
  const t = ctx.currentTime;
  if (active) {
    lineOsc.frequency.setTargetAtTime(320 + tension * 9, t, 0.05);
    lineGain.gain.setTargetAtTime(0.015 + tension * 0.0006, t, 0.05);
  } else {
    lineGain.gain.setTargetAtTime(0, t, 0.08);
  }
}

const SCALE = [262, 294, 330, 392, 440, 523, 587, 659];
const MELODY = [0, 2, 4, 3, 2, 0, -1, 1, 2, 4, 5, 4, 2, 1, 0, -1];

// Called every frame; schedules a plucked note now and then.
export function tickMusic(dt, timeOfDay, muted) {
  if (!ctx || muted) return;
  musicTimer -= dt;
  if (musicTimer > 0) return;
  const night = timeOfDay > 0.78;
  musicTimer = night ? 1.5 + Math.random() * 1.4 : 0.85 + Math.random() * 0.9;
  const step = MELODY[noteIndex % MELODY.length];
  noteIndex++;
  if (step < 0) return;
  const freq = SCALE[step] * (night ? 0.5 : 1);
  tone(freq, 1.6, 'triangle', 0.055);
  tone(freq * 2, 0.7, 'sine', 0.018);
  if (noteIndex % 8 === 0) tone(SCALE[0] / 2, 3.2, 'sine', 0.05);
}

// HAMMERFALL sound: every noise is synthesised with WebAudio — granite
// clacks, broom swish, stone rumble and a small arena crowd. No files.

let ctx = null;
let muted = false;
let rumble = null;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noiseBuffer(ac, seconds) {
  const buffer = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Granite on granite: a short bright knock with a low body thump.
export function clack(strength = 0.6) {
  if (muted) return;
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.05 + strength * 0.3, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  const knock = ac.createOscillator();
  knock.type = 'triangle';
  knock.frequency.setValueAtTime(1900 + strength * 900, t);
  knock.frequency.exponentialRampToValueAtTime(700, t + 0.07);
  const body = ac.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(210, t);
  body.frequency.exponentialRampToValueAtTime(90, t + 0.14);
  knock.connect(gain); body.connect(gain); gain.connect(ac.destination);
  knock.start(t); body.start(t);
  knock.stop(t + 0.18); body.stop(t + 0.18);
}

// Broom on pebbled ice while sweeping.
export function sweepSwish(intensity = 0.7) {
  if (muted) return;
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, 0.22);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2600;
  filter.Q.value = 0.7;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.exponentialRampToValueAtTime(0.05 + intensity * 0.09, t + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  src.connect(filter); filter.connect(gain); gain.connect(ac.destination);
  src.start(t);
}

// Low rumble that follows a sliding stone; call updateRumble each frame.
export function startRumble() {
  if (muted || rumble) return;
  const ac = audio(); if (!ac) return;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, 1.4);
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const gain = ac.createGain();
  gain.gain.value = 0.0;
  src.connect(filter); filter.connect(gain); gain.connect(ac.destination);
  src.start();
  rumble = { src, gain, filter };
}

export function updateRumble(speed) {
  if (!rumble || !ctx) return;
  const target = muted ? 0 : Math.min(0.14, speed * 0.022);
  rumble.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  rumble.filter.frequency.setTargetAtTime(220 + speed * 55, ctx.currentTime, 0.08);
}

export function stopRumble() {
  if (!rumble || !ctx) return;
  const { src, gain } = rumble;
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  setTimeout(() => { try { src.stop(); } catch { /* already stopped */ } }, 260);
  rumble = null;
}

// A small crowd swell for a made shot or a won end.
export function crowdSwell(big = false) {
  if (muted) return;
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, big ? 2.2 : 1.1);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(700, t);
  filter.frequency.linearRampToValueAtTime(1150, t + 0.35);
  filter.Q.value = 0.45;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.exponentialRampToValueAtTime(big ? 0.16 : 0.08, t + 0.32);
  gain.gain.exponentialRampToValueAtTime(0.001, t + (big ? 2.1 : 1.05));
  src.connect(filter); filter.connect(gain); gain.connect(ac.destination);
  src.start(t);
}

// UI confirmation blip and the end-of-end chime.
export function blip(freq = 660) {
  if (muted) return;
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.06, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  osc.connect(gain); gain.connect(ac.destination);
  osc.start(t); osc.stop(t + 0.16);
}

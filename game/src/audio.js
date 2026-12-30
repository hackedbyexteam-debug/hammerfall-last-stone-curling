// Arena sound from WebAudio alone: sliding granite, broom swish, stone clack,
// and a crowd swell when the house changes hands. No audio files.
let ctx = null, slideGain = null, sweepGain = null, muted = false;

export function ensureAudio() {
  if (ctx || muted) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const noise = makeNoiseSource(ctx);
    const slideFilter = ctx.createBiquadFilter();
    slideFilter.type = 'lowpass'; slideFilter.frequency.value = 420;
    slideGain = ctx.createGain(); slideGain.gain.value = 0;
    noise.connect(slideFilter).connect(slideGain).connect(ctx.destination);
    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = 'bandpass'; sweepFilter.frequency.value = 2400; sweepFilter.Q.value = 0.8;
    sweepGain = ctx.createGain(); sweepGain.gain.value = 0;
    noise.connect(sweepFilter).connect(sweepGain).connect(ctx.destination);
  } catch { ctx = null; }
}
function makeNoiseSource(audioCtx) {
  const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {           // pinkish rumble, like granite on pebble
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28;
    data[i] = last * 1.6;
  }
  const src = audioCtx.createBufferSource();
  src.buffer = buffer; src.loop = true; src.start();
  return src;
}
export function setSlideLevel(speed, sweeping) {
  if (!ctx) return;
  const t = ctx.currentTime;
  slideGain.gain.setTargetAtTime(Math.min(0.22, speed / 2400), t, 0.08);
  sweepGain.gain.setTargetAtTime(sweeping && speed > 30 ? 0.10 : 0, t, 0.05);
}
export function stoneClack(strength) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1900 + strength * 900, t);
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.09);
  gain.gain.setValueAtTime(0.05 + strength * 0.30, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t); osc.stop(t + 0.18);
}
export function crowdSwell(big) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const src = makeNoiseSource(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 0.5;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(big ? 0.20 : 0.08, t + 0.25);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 2.4 : 1.2));
  src.connect(filter).connect(gain).connect(ctx.destination);
}
export function toggleMute() {
  muted = !muted;
  if (ctx) { if (muted) ctx.suspend(); else ctx.resume(); }
  return muted;
}

// Kiçik səs effektləri (WebAudio ilə yaradılır, fayl lazım deyil):
// çeynəmə, qurtum, qələm cızıltısı, kağız, şkaf qapısı.
let ac = null;
let noise = null;
function ctx() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
    } catch (_) {
      return null;
    }
    const len = ac.sampleRate;
    noise = ac.createBuffer(1, len, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function burst(t0, dur, type, freq, q, gain) {
  const a = ctx();
  if (!a) return;
  const src = a.createBufferSource();
  src.buffer = noise;
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0, Math.random() * 0.5, dur + 0.05);
}
export const sfx = {
  unlock: () => ctx(),
  /** Çeynəmə: 3 qısa xırçıltı. */
  chew() {
    const a = ctx();
    if (!a) return;
    const t = a.currentTime;
    for (let k = 0; k < 3; k++) burst(t + k * 0.22, 0.09, 'lowpass', 900 + Math.random() * 500, 1, 0.22);
  },
  /** Almanı dişləmək: kəskin xırt. */
  crunch() {
    const a = ctx();
    if (!a) return;
    const t = a.currentTime;
    burst(t, 0.07, 'highpass', 2500, 0.7, 0.3);
    for (let k = 1; k < 4; k++) burst(t + k * 0.2, 0.08, 'lowpass', 1100, 1, 0.18);
  },
  /** Çay qurtumu. */
  sip() {
    const a = ctx();
    if (!a) return;
    burst(a.currentTime, 0.35, 'bandpass', 700, 3, 0.18);
    burst(a.currentTime + 0.45, 0.12, 'lowpass', 400, 1, 0.12);
  },
  /** Qələmlə yazmaq. */
  pen() {
    const a = ctx();
    if (!a) return;
    const t = a.currentTime;
    for (let k = 0; k < 4; k++) burst(t + k * 0.13, 0.1, 'bandpass', 3800 + Math.random() * 800, 4, 0.06);
  },
  /** Kağız / kitab vərəqi. */
  paper() {
    const a = ctx();
    if (!a) return;
    burst(a.currentTime, 0.25, 'highpass', 1800, 0.5, 0.12);
  },
  /** Şkaf qapısı. */
  door() {
    const a = ctx();
    if (!a) return;
    const t = a.currentTime;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 0.16);
    burst(t, 0.06, 'lowpass', 600, 1, 0.2);
  },
};

// Fon musiqisi: WebAudio ilə yaradılan sakit, şən melodiya (fayl yoxdur, lisenziya problemi yoxdur).
let ac = null;
let master = null;
let timer = 0;
let on = false;
let wanted = true;
let blocked = false; // dərs, pauza
let nextT = 0;
let step = 0;
const BPM = 92;
const S = 60 / BPM / 2; // səkkizlik
// C majör pentatonika ilə 4 akkordluq dövr: C, Am, F, G
const chords = [
  [48, 52, 55],
  [45, 48, 52],
  [41, 45, 48],
  [43, 47, 50],
];
const melody = [
  [72, 0, 76, 0, 79, 76, 74, 0, 72, 0, 74, 76, 0, 0, 72, 0],
  [69, 0, 72, 0, 76, 0, 74, 72, 69, 0, 72, 0, 74, 0, 0, 0],
  [69, 0, 72, 74, 77, 0, 76, 0, 74, 72, 0, 69, 72, 0, 0, 0],
  [71, 0, 74, 0, 79, 0, 77, 76, 74, 0, 71, 0, 74, 0, 79, 0],
];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function note(freq, t, dur, type, vol) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function schedule() {
  while (nextT < ac.currentTime + 0.6) {
    const bar = Math.floor(step / 16) % 4;
    const i = step % 16;
    const m = melody[bar][i];
    if (m) note(hz(m), nextT, S * 1.8, 'triangle', 0.22);
    if (i % 4 === 0) for (const c of chords[bar]) note(hz(c), nextT, S * 3.6, 'sine', 0.12);
    if (i % 8 === 0) note(hz(chords[bar][0] - 12), nextT, S * 2, 'sine', 0.25);
    nextT += S;
    step++;
  }
}

function update() {
  const should = wanted && !blocked;
  if (should === on) return;
  on = should;
  if (on) {
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain();
        master.gain.value = 0.0001;
        master.connect(ac.destination);
      }
      ac.resume();
      nextT = ac.currentTime + 0.1;
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(level, ac.currentTime, 0.6);
      clearInterval(timer);
      timer = setInterval(schedule, 200);
    } catch (_) {
      on = false;
    }
  } else if (ac) {
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setTargetAtTime(0.0001, ac.currentTime, 0.25);
    clearInterval(timer);
    timer = setTimeout(() => ac && ac.suspend(), 900);
  }
}

let level = 0.05;
export const music = {
  setEnabled(v) {
    wanted = !!v;
    update();
  },
  block(v) {
    blocked = !!v;
    update();
  },
  /** Danışıq zamanı musiqini bir az aşağı sal. */
  duck(sec = 2.5) {
    if (!on || !ac) return;
    const t = ac.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(level * 0.3, t, 0.1);
    master.gain.setTargetAtTime(level, t + sec, 0.5);
  },
  // Android WebView səsi yalnız toxunuşdan sonra açır
  unlock() {
    if (ac && on) ac.resume();
    else update();
  },
};

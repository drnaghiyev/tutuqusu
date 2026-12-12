// Fon musiqisi: WebAudio ilə yaradılan sakit, şən melodiya (fayl yoxdur, lisenziya problemi yoxdur).
let ac = null;
let master = null;
let timer = 0;
let on = false;
let wanted = true;
let blocked = false; // dərs, pauza
let nextT = 0;
let step = 0;
const BPM = 76;
const S = 60 / BPM / 2; // səkkizlik
// Yumşaq "musiqi qutusu": I–vi–IV–V, arpecio + sakit bas, lowpass və əks-səda
const chords = [
  [60, 64, 67, 72],
  [57, 60, 64, 69],
  [53, 57, 60, 65],
  [55, 59, 62, 67],
];
const arp = [0, 1, 2, 3, 2, 1, 2, 1];
const tune = [
  [76, 0, 0, 79, 0, 0, 77, 76],
  [72, 0, 0, 74, 0, 76, 0, 0],
  [72, 0, 0, 69, 0, 72, 0, 74],
  [71, 0, 0, 74, 0, 0, 0, 0],
];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
let bus = null;

function note(freq, t, dur, vol, type = 'sine') {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function schedule() {
  while (nextT < ac.currentTime + 0.6) {
    const bar = Math.floor(step / 8) % 4;
    const i = step % 8;
    const ch = chords[bar];
    // arpecio: zəng kimi yumşaq
    note(hz(ch[arp[i]] + 12), nextT, S * 3, 0.1);
    // melodiya hər ikinci dövrdə
    const m = tune[bar][i];
    if (m && Math.floor(step / 32) % 2 === 1) note(hz(m + 12), nextT, S * 4, 0.07, 'triangle');
    if (i === 0) note(hz(ch[0] - 24), nextT, S * 7, 0.18);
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
        // Yumşaltma: yüksək tezlikləri kəs, kiçik əks-səda əlavə et
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1800;
        const dl = ac.createDelay();
        dl.delayTime.value = S * 3;
        const fb = ac.createGain();
        fb.gain.value = 0.28;
        bus = ac.createGain();
        bus.connect(lp);
        lp.connect(master);
        lp.connect(dl);
        dl.connect(fb);
        fb.connect(dl);
        fb.connect(master);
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

let level = 0.035;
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

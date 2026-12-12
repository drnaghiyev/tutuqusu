import * as THREE from 'three';

// Prosedur (kodla çəkilən) teksturalar: əlavə şəkil faylı lazım deyil.

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

// Sabit təsadüfi ədədlər (hər dəfə eyni görünüş)
let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

export function grassTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#7CB342';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const l = 30 + rnd() * 25;
    g.fillStyle = `hsl(${85 + rnd() * 25}, 45%, ${l}%)`;
    g.fillRect(rnd() * 256, rnd() * 256, 2, 3 + rnd() * 3);
  }
  return tex(c, 24, 24);
}

export function pathTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#CFC6B4';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = (y / 32) % 2 ? -32 : 0; x < 256; x += 64) {
      g.fillStyle = `hsl(35, 18%, ${74 + rnd() * 8}%)`;
      g.fillRect(x + 2, y + 2, 60, 28);
    }
  }
  return tex(c, 2, 8);
}

export function woodFloorTexture() {
  const [c, g] = canvas(512, 512);
  for (let i = 0; i < 8; i++) {
    const y = i * 64;
    g.fillStyle = `hsl(30, ${40 + rnd() * 10}%, ${52 + rnd() * 10}%)`;
    g.fillRect(0, y, 512, 64);
    g.strokeStyle = 'rgba(80,50,20,0.25)';
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      const yy = y + 8 + rnd() * 48;
      g.moveTo(0, yy);
      g.bezierCurveTo(170, yy + rnd() * 6 - 3, 340, yy + rnd() * 6 - 3, 512, yy);
      g.stroke();
    }
    g.fillStyle = 'rgba(60,35,15,0.5)';
    g.fillRect(0, y, 512, 2);
    const cut = rnd() * 512;
    g.fillRect(cut, y, 2, 64);
  }
  return tex(c, 3, 3);
}

export function tileTexture() {
  const [c, g] = canvas(256, 256);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      g.fillStyle = (x + y) % 2 ? '#ECEFF1' : '#CFD8DC';
      g.fillRect(x * 64, y * 64, 64, 64);
    }
  }
  g.strokeStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i <= 256; i += 64) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 256);
    g.moveTo(0, i);
    g.lineTo(256, i);
    g.stroke();
  }
  return tex(c, 2, 12);
}

export function brickTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#E8D5B5';
  g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const off = row % 2 ? 16 : 0;
    for (let x = -32; x < 256; x += 32) {
      g.fillStyle = `hsl(28, 55%, ${66 + rnd() * 10}%)`;
      g.fillRect(x + off + 1, row * 16 + 1, 30, 14);
    }
  }
  return tex(c, 4, 2);
}

export function plasterTexture(color = '#FFF6E5') {
  const [c, g] = canvas(128, 128);
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(0,0,0,${rnd() * 0.035})`;
    g.fillRect(rnd() * 128, rnd() * 128, 2, 2);
  }
  // Aşağıda rəngli zolaq (panel)
  return tex(c, 2, 1);
}

/** Yazılı lövhə: başlıq və sətirlər, təbaşir effekti. */
export function boardTexture(title, lines = []) {
  const [c, g] = canvas(1024, 512);
  g.fillStyle = '#2E5E4E';
  g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(255,255,255,${rnd() * 0.04})`;
    g.fillRect(rnd() * 1024, rnd() * 512, 3, 3);
  }
  g.strokeStyle = '#8D6E63';
  g.lineWidth = 24;
  g.strokeRect(0, 0, 1024, 512);
  g.fillStyle = '#F5F5F5';
  g.textAlign = 'center';
  g.font = 'bold 80px "Noto Sans", Roboto, sans-serif';
  g.fillText(title, 512, 120, 960);
  g.font = '48px "Noto Sans", Roboto, sans-serif';
  lines.slice(0, 4).forEach((l, i) => g.fillText(l, 512, 220 + i * 70, 960));
  return tex(c);
}

/** Divar plakatı (emoji və yazı). */
export function posterTexture(big, small, bg = '#FFFFFF', fg = '#37474F') {
  const [c, g] = canvas(256, 320);
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 320);
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 10;
  g.strokeRect(0, 0, 256, 320);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = fg;
  g.font = `bold ${big.length > 4 ? 64 : 120}px "Noto Sans", Roboto, sans-serif`;
  g.fillText(big, 128, 140, 236);
  g.font = 'bold 36px "Noto Sans", Roboto, sans-serif';
  g.fillText(small, 128, 270, 236);
  return tex(c);
}

export function screenTexture(color = '#1E88E5', label = '') {
  const [c, g] = canvas(128, 96);
  const gr = g.createLinearGradient(0, 0, 128, 96);
  gr.addColorStop(0, color);
  gr.addColorStop(1, '#0D47A1');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 96);
  g.fillStyle = '#FFFFFF';
  g.font = 'bold 40px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, 64, 48);
  return tex(c);
}

export function skyTexture() {
  const [c, g] = canvas(16, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#4FA3E0');
  gr.addColorStop(0.55, '#A9D8F5');
  gr.addColorStop(1, '#E8F6FF');
  g.fillStyle = gr;
  g.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function flagTexture() {
  const [c, g] = canvas(384, 192);
  g.fillStyle = '#00B5E2';
  g.fillRect(0, 0, 384, 64);
  g.fillStyle = '#EF3340';
  g.fillRect(0, 64, 384, 64);
  g.fillStyle = '#509E2F';
  g.fillRect(0, 128, 384, 64);
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(180, 96, 24, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#EF3340';
  g.beginPath();
  g.arc(187, 96, 19.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? 13 : 6;
    const a = (i / 16) * Math.PI * 2;
    const x = 214 + Math.cos(a) * r;
    const y = 96 + Math.sin(a) * r;
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Kətan üzərində yazı/emoji (lövhəciklər üçün). */
export function labelTexture(text, { w = 640, h = 160, bg = '#FFFFFF', fg = '#263238', font = 64, radius = 36 } = {}) {
  const [c, g] = canvas(w, h);
  if (bg) {
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(0, 0, w, h, radius);
    g.fill();
  }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Uzun yazı sıxılıb oxunmaz olmasın: əvvəlcə şrifti kiçilt, lazım olsa iki sətrə böl
  let size = font;
  const fit = () => (g.font = `bold ${size}px "Noto Sans", Roboto, sans-serif`);
  fit();
  while (size > font * 0.62 && g.measureText(text).width > w - 32) {
    size -= 2;
    fit();
  }
  if (g.measureText(text).width > w - 32 && text.includes(' ')) {
    const words = text.split(' ');
    let best = 1;
    let bestW = Infinity;
    for (let k = 1; k < words.length; k++) {
      const a = words.slice(0, k).join(' ');
      const b = words.slice(k).join(' ');
      const m = Math.max(g.measureText(a).width, g.measureText(b).width);
      if (m < bestW) {
        bestW = m;
        best = k;
      }
    }
    size = Math.min(font, Math.floor(h * 0.4));
    fit();
    while (size > 18 && bestW * (size / parseFloat(g.font.match(/(\d+)px/)[1])) > w - 32) {
      size -= 2;
      fit();
      bestW = Math.max(g.measureText(words.slice(0, best).join(' ')).width, g.measureText(words.slice(best).join(' ')).width);
    }
    g.fillText(words.slice(0, best).join(' '), w / 2, h * 0.3 + 2);
    g.fillText(words.slice(best).join(' '), w / 2, h * 0.72 + 2);
  } else {
    g.fillText(text, w / 2, h / 2 + 4, w - 24);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Asma tavan plitələri (Armstrong tipli), boz xətlərlə. */
export function ceilingTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#F7F7F2';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(0,0,0,${rnd() * 0.05})`;
    g.fillRect(rnd() * 128, rnd() * 128, 1.5, 1.5);
  }
  g.strokeStyle = '#C9CBC4';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 128, 128);
  return tex(c, 1, 1);
}

/** Dəhliz üçün şəkil: mənzərə (dağ, göl, günəş) və ya uşaq rəsmi. */
export function paintingTexture(seed = 0) {
  const [c, g] = canvas(256, 192);
  const r = (k) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  const sky = g.createLinearGradient(0, 0, 0, 120);
  const skies = [['#81D4FA', '#E1F5FE'], ['#FFAB91', '#FFF3E0'], ['#B39DDB', '#FCE4EC'], ['#80DEEA', '#F1F8E9']];
  const [s1, s2] = skies[seed % skies.length];
  sky.addColorStop(0, s1);
  sky.addColorStop(1, s2);
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 192);
  g.fillStyle = '#FFD54F';
  g.beginPath();
  g.arc(40 + r(1) * 170, 30 + r(2) * 30, 16, 0, Math.PI * 2);
  g.fill();
  const hills = ['#5D8A66', '#7CB342', '#8D6E63', '#607D8B'];
  for (let k = 0; k < 3; k++) {
    g.fillStyle = hills[(seed + k) % hills.length];
    g.beginPath();
    g.moveTo(0, 192);
    const base = 90 + k * 25;
    for (let x = 0; x <= 256; x += 32) g.lineTo(x, base - Math.abs(Math.sin(x * 0.02 + seed + k)) * (50 - k * 12));
    g.lineTo(256, 192);
    g.fill();
  }
  g.fillStyle = '#4FC3F7';
  g.fillRect(0, 160, 256, 32);
  for (let k = 0; k < 4; k++) {
    const x = 20 + r(k + 5) * 216;
    g.fillStyle = '#5D4037';
    g.fillRect(x - 2, 140, 4, 20);
    g.fillStyle = '#2E7D32';
    g.beginPath();
    g.arc(x, 136, 10, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c);
}

/** Portret (stilizə olunmuş) və altında ad lövhəsi. */
export function portraitTexture(name, seed = 0) {
  const [c, g] = canvas(192, 256);
  const bgs = ['#5D4037', '#37474F', '#4E342E', '#263238', '#3E2723'];
  g.fillStyle = bgs[seed % bgs.length];
  g.fillRect(0, 0, 192, 256);
  const grd = g.createRadialGradient(96, 100, 10, 96, 100, 120);
  grd.addColorStop(0, 'rgba(255,224,178,0.35)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 192, 256);
  // Çiyinlər və geyim
  g.fillStyle = ['#1A237E', '#004D40', '#4A148C', '#BF360C', '#212121'][seed % 5];
  g.beginPath();
  g.ellipse(96, 230, 80, 55, 0, Math.PI, 0);
  g.fill();
  // Üz
  g.fillStyle = '#E0AC69';
  g.beginPath();
  g.ellipse(96, 112, 38, 48, 0, 0, Math.PI * 2);
  g.fill();
  // Saç / papaq
  g.fillStyle = seed % 3 === 0 ? '#ECEFF1' : '#3E2723';
  g.beginPath();
  g.ellipse(96, 80, 42, 26, 0, Math.PI, 0);
  g.fill();
  if (seed % 2 === 0) {
    // Bığ və saqqal
    g.fillStyle = '#4E342E';
    g.beginPath();
    g.ellipse(96, 140, 30, 22, 0, 0, Math.PI);
    g.fill();
  }
  g.fillStyle = '#263238';
  for (const x of [82, 110]) {
    g.beginPath();
    g.arc(x, 108, 4, 0, Math.PI * 2);
    g.fill();
  }
  // Ad lövhəsi
  g.fillStyle = '#C9A227';
  g.fillRect(16, 222, 160, 26);
  g.fillStyle = '#212121';
  g.font = 'bold 17px sans-serif';
  g.textAlign = 'center';
  g.fillText(name, 96, 241, 150);
  return tex(c);
}

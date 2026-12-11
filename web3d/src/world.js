import * as THREE from 'three';

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts });

/** Kətan üzərində yazı/emoji ilə tekstura. */
export function textTexture(lines, { w = 512, h = 192, bg = '#FFFFFF', fg = '#263238', font = 64, radius = 36 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(0, 0, w, h, radius);
  g.fill();
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const arr = Array.isArray(lines) ? lines : [lines];
  arr.forEach((line, i) => {
    const size = i === 0 ? font : Math.round(font * 0.6);
    g.font = `bold ${size}px "Noto Sans", "Roboto", sans-serif`;
    const y = h / 2 + (i - (arr.length - 1) / 2) * font * 0.95;
    g.fillText(line, w / 2, y, w - 24);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function signSprite(lines, opts = {}, scale = 2.4) {
  const tex = textTexture(lines, opts);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  s.scale.set(scale, (scale * (opts.h ?? 192)) / (opts.w ?? 512), 1);
  return s;
}

function tree(x, z, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, 0.2 * s, 1.4 * s, 8), mat('#8D6E63'));
  trunk.position.y = 0.7 * s;
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 * s, 1), mat('#66BB6A', { flatShading: true }));
  crown.position.y = 1.9 * s;
  const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 * s, 1), mat('#81C784', { flatShading: true }));
  crown2.position.set(0.4 * s, 2.4 * s, 0.2 * s);
  g.add(trunk, crown, crown2);
  g.position.set(x, 0, z);
  return g;
}

function flagTexture() {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#00B5E2';
  g.fillRect(0, 0, 384, 64);
  g.fillStyle = '#EF3340';
  g.fillRect(0, 64, 384, 64);
  g.fillStyle = '#509E2F';
  g.fillRect(0, 128, 384, 64);
  // Aypara
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(180, 96, 24, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#EF3340';
  g.beginPath();
  g.arc(187, 96, 19.5, 0, Math.PI * 2);
  g.fill();
  // Səkkizguşəli ulduz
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

/** Tutuquşu maskotu. */
export function buildParrot() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 16), mat('#43A047'));
  body.scale.set(0.9, 1.2, 0.9);
  body.position.y = 0.4;
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), mat('#DCEDC8'));
  belly.scale.set(0.9, 1.2, 0.6);
  belly.position.set(0, 0.35, 0.15);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 16), mat('#4CAF50'));
  head.position.set(0, 0.92, 0.05);
  const crest = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mat('#E53935'));
  crest.position.set(0, 1.15, -0.05);
  crest.scale.set(1, 0.6, 1.4);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 12), mat('#FFB300'));
  beak.rotation.x = Math.PI / 2 + 0.5;
  beak.position.set(0, 0.86, 0.32);
  g.add(body, belly, head, crest, beak);
  for (const x of [-0.11, 0.11]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), mat('#FFFFFF'));
    eyeW.position.set(x, 0.97, 0.22);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), mat('#1B1B1B'));
    eye.position.set(x, 0.97, 0.28);
    g.add(eyeW, eye);
  }
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat('#2E7D32'));
    w.scale.set(0.35, 1, 0.8);
    w.position.set(s * 0.32, 0.45, -0.02);
    g.add(w);
    wings.push(w);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 8), mat('#1E88E5'));
  tail.rotation.x = -2.6;
  tail.position.set(0, 0.05, -0.32);
  g.add(tail);
  g.userData.wings = wings;
  return g;
}

/**
 * Məktəb səhnəsi: həyət, bayraq, ağaclar, giriş qapısı, dəhliz və otaq qapıları.
 * Qaytarır: { group, doors: [{room, pos, side}], walkable(x,z), parrot }
 */
export function buildSchool(rooms, schoolName) {
  const group = new THREE.Group();
  const doors = [];

  // Yer
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(80, 90), mat('#9CCC65'));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, 0, -10);
  group.add(grass);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(3, 20), mat('#E0D6C3'));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.01, 16);
  group.add(path);
  const yard = new THREE.Mesh(new THREE.CircleGeometry(5, 32), mat('#E0D6C3'));
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(0, 0.012, 13);
  group.add(yard);

  // Dəhlizin ölçüləri: qapılar hər iki tərəfdə, 7 vahid aralıqla
  const perSide = Math.ceil(rooms.length / 2);
  const spacing = 7;
  const front = 6;
  const back = front - 4 - perSide * spacing;
  const halfW = 3;
  const wallH = 3.2;
  const roomDepth = 8;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, front - back), mat('#D7B98E'));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, (front + back) / 2);
  group.add(floor);
  // Xalça
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.6, front - back - 2), mat('#EF9A9A'));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.03, (front + back) / 2);
  group.add(rug);

  const wallM = mat('#FFF3E0');
  const outerM = mat('#FFCC80');
  const addBox = (w, h, d, x, y, z, m) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    group.add(b);
    return b;
  };

  // Ön divar (giriş qapısı ilə)
  const facadeW = halfW * 2 + roomDepth * 2;
  const doorGap = 2.4;
  const sideW = (facadeW - doorGap) / 2;
  addBox(sideW, wallH + 1, 0.4, -(doorGap / 2 + sideW / 2), (wallH + 1) / 2, front, outerM);
  addBox(sideW, wallH + 1, 0.4, doorGap / 2 + sideW / 2, (wallH + 1) / 2, front, outerM);
  addBox(doorGap, 1.2, 0.4, 0, wallH + 0.4, front, outerM);
  // Pəncərələr
  const winM = mat('#81D4FA', { roughness: 0.2, metalness: 0.1 });
  for (const x of [-9, -5.5, 5.5, 9]) addBox(1.6, 1.2, 0.1, x, 2.1, front + 0.22, winM);
  // Dam (ön tərəf)
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2.2, facadeW + 1, 3, 1), mat('#E57373', { flatShading: true }));
  roof.rotation.z = Math.PI / 2;
  roof.rotation.x = Math.PI;
  roof.scale.set(1, 1, 0.5);
  roof.position.set(0, wallH + 1.6, front - 0.2);
  group.add(roof);
  const sign = signSprite(['🏫 ' + schoolName], { w: 1024, h: 160, bg: '#FFFFFF', fg: '#00695C', font: 84 }, 6.5);
  sign.position.set(0, wallH + 2.2, front + 0.6);
  group.add(sign);

  // Dəhlizin arxa divarı
  addBox(facadeW, wallH, 0.4, 0, wallH / 2, back, wallM);

  // Otaqlar
  const doorFrameM = mat('#FFFFFF');
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    const side = i % 2 === 0 ? -1 : 1;
    const idx = Math.floor(i / 2);
    const z = front - 4 - idx * spacing;
    const zMin = z - spacing / 2;
    // Otaq bloku (içəri girilmir, Flutter ekranı açılır)
    const roomColor = new THREE.Color(room.color);
    const block = addBox(roomDepth, wallH, spacing - 0.2, side * (halfW + roomDepth / 2), wallH / 2, z, mat(roomColor.clone().lerp(new THREE.Color('#FFFFFF'), 0.55)));
    block.userData.room = room.id;
    const top = addBox(roomDepth, 0.2, spacing - 0.2, side * (halfW + roomDepth / 2), wallH + 0.1, z, mat(roomColor));
    top.userData.room = room.id;
    // Damın üstündə böyük emoji (yuxarıdan görünsün)
    const roofSign = signSprite([room.emoji], { w: 256, h: 256, bg: 'rgba(255,255,255,0.0)', font: 180 }, 3);
    roofSign.position.set(side * (halfW + roomDepth / 2), wallH + 1.8, z);
    group.add(roofSign);

    // Dəhliz divarı (qapı boşluğu ilə)
    const dW = 1.8;
    const wx = side * halfW;
    const seg = (spacing - dW) / 2;
    addBox(0.3, wallH, seg, wx, wallH / 2, zMin + seg / 2, wallM);
    addBox(0.3, wallH, seg, wx, wallH / 2, zMin + spacing - seg / 2, wallM);
    addBox(0.3, wallH - 2.4, dW, wx, 2.4 + (wallH - 2.4) / 2, z, wallM);
    // Qapı
    const doorM = mat(room.color);
    const door = addBox(0.12, 2.3, dW - 0.2, wx + side * 0.12, 1.15, z, doorM);
    door.userData.room = room.id;
    addBox(0.16, 0.12, dW, wx, 2.4, z, doorFrameM);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat('#FFD54F', { metalness: 0.5, roughness: 0.3 }));
    knob.position.set(wx - side * 0.02, 1.1, z + 0.55);
    group.add(knob);
    // Lövhə
    const plate = signSprite([room.emoji + ' ' + room.title], { w: 640, h: 160, bg: room.color, fg: '#FFFFFF', font: 64 }, 2.4);
    plate.material.depthTest = false;
    plate.renderOrder = 10;
    plate.position.set(wx - side * 1.3, 3.1, z);
    group.add(plate);
    doors.push({ room, pos: new THREE.Vector3(wx - side * 0.9, 0, z), side, mesh: door });
  }

  // Yan divarlar (dəhlizdən kənar xarici)
  const totalLen = front - back;
  for (const s of [-1, 1]) addBox(0.4, wallH, totalLen, s * (halfW + roomDepth), wallH / 2, (front + back) / 2, outerM);

  // Həyət bəzəkləri
  for (const [x, z, s] of [[-8, 12, 1.2], [8, 12, 1.1], [-13, 18, 1.4], [12, 19, 1.3], [-6, 22, 1], [7, 24, 1.2], [-16, 8, 1.3], [16, 8, 1.2]]) {
    group.add(tree(x, z, s));
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6, 8), mat('#B0BEC5', { metalness: 0.6, roughness: 0.3 }));
  pole.position.set(4, 3, 9.5);
  group.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9, 12, 1), new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
  flag.position.set(4.92, 5.4, 9.5);
  group.add(flag);

  // Skamyalar
  for (const x of [-4, 4]) {
    addBox(1.6, 0.1, 0.5, x, 0.45, 15, mat('#A1887F'));
    addBox(0.1, 0.45, 0.4, x - 0.7, 0.22, 15, mat('#6D4C41'));
    addBox(0.1, 0.45, 0.4, x + 0.7, 0.22, 15, mat('#6D4C41'));
  }

  // Tutuquşu maskotu girişdə
  const parrot = buildParrot();
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 12), mat('#8D6E63'));
  stand.position.set(-2.2, 0.5, 8);
  group.add(stand);
  parrot.position.set(-2.2, 1, 8);
  group.add(parrot);

  function walkable(x, z) {
    if (z > front + 0.35) return Math.abs(x) < 25 && z < 30 && !(Math.hypot(x + 2.2, z - 8) < 0.7) && !(Math.hypot(x - 4, z - 9.5) < 0.3);
    if (z > front - 0.35) return Math.abs(x) < doorGap / 2 - 0.3;
    return Math.abs(x) < halfW - 0.45 && z > back + 0.5;
  }

  return { group, doors, walkable, parrot, flag, front, back };
}

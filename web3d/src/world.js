import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildAvatar } from './avatar.js';
import * as T from './textures.js';

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts });

export const LAYOUT = {
  front: 6, // binanın ön divarı (z)
  halfW: 3, // dəhlizin yarı eni
  roomW: 10, // otağın z boyu
  roomD: 11, // otağın x boyu (dərinlik)
  wallH: 3.2, // real sinif otağı hündürlüyü (≈3.2 m)
  doorW: 2.6,
};

/** Sprite lövhə (həmişə kameraya baxır). */
export function sprite(text, opts = {}, scale = 2.4) {
  const w = opts.w ?? 640;
  const h = opts.h ?? 160;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.labelTexture(text, opts), transparent: true }));
  s.scale.set(scale, (scale * h) / w, 1);
  return s;
}

function tree(x, z, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, 0.22 * s, 1.6 * s, 8), mat('#795548'));
  trunk.position.y = 0.8 * s;
  trunk.castShadow = true;
  g.add(trunk);
  const leaf = mat('#5DAA4F', { flatShading: true });
  const leaf2 = mat('#7BC26B', { flatShading: true });
  for (const [dx, dy, dz, r, m] of [[0, 2.1, 0, 1, leaf], [0.5, 2.6, 0.2, 0.7, leaf2], [-0.45, 2.5, -0.2, 0.65, leaf2]]) {
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 1), m);
    c.position.set(dx * s, dy * s, dz * s);
    c.castShadow = true;
    g.add(c);
  }
  g.position.set(x, 0, z);
  return g;
}

/** Tutuquşu maskotu. */
export function buildParrot() {
  const g = new THREE.Group();
  const add = (geo, color, pos, scale) => {
    const m = new THREE.Mesh(geo, mat(color));
    m.position.set(...pos);
    if (scale) m.scale.set(...scale);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE.SphereGeometry(0.35, 20, 16), '#43A047', [0, 0.4, 0], [0.9, 1.2, 0.9]);
  add(new THREE.SphereGeometry(0.25, 16, 12), '#DCEDC8', [0, 0.35, 0.15], [0.9, 1.2, 0.6]);
  add(new THREE.SphereGeometry(0.27, 20, 16), '#4CAF50', [0, 0.92, 0.05]);
  add(new THREE.SphereGeometry(0.12, 12, 10), '#E53935', [0, 1.15, -0.05], [1, 0.6, 1.4]);
  const beak = add(new THREE.ConeGeometry(0.09, 0.22, 12), '#FFB300', [0, 0.86, 0.32]);
  beak.rotation.x = Math.PI / 2 + 0.5;
  for (const x of [-0.11, 0.11]) {
    add(new THREE.SphereGeometry(0.075, 12, 10), '#FFFFFF', [x, 0.97, 0.22]);
    add(new THREE.SphereGeometry(0.04, 10, 8), '#1B1B1B', [x, 0.97, 0.28]);
  }
  const wings = [-1, 1].map((s) => add(new THREE.SphereGeometry(0.22, 12, 10), '#2E7D32', [s * 0.32, 0.45, -0.02], [0.35, 1, 0.8]));
  const tail = add(new THREE.ConeGeometry(0.12, 0.6, 8), '#1E88E5', [0, 0.05, -0.32]);
  tail.rotation.x = -2.6;
  g.userData.wings = wings;
  return g;
}

// Müəllimlərin görünüşü (fənnə görə)
const TEACHERS = [
  { skin: '#F1C27D', hair: 'buns', hairColor: '#3B2219', shirt: '#7E57C2', pants: '#37474F', shoes: '#5D4037', accessory: 'glasses' },
  { skin: '#E0AC69', hair: 'short', hairColor: '#1B1B1B', shirt: '#546E7A', pants: '#263238', shoes: '#3E2723', accessory: 'none' },
  { skin: '#FFE0BD', hair: 'long', hairColor: '#6D4C41', shirt: '#26A69A', pants: '#37474F', shoes: '#5D4037', accessory: 'none' },
  { skin: '#C68642', hair: 'short', hairColor: '#3B2219', shirt: '#EF6C00', pants: '#3E2723', shoes: '#212121', accessory: 'glasses' },
];

/**
 * Bütün məktəb. Qaytarır:
 *  group, colliders (xz AABB-lər), rooms (hər otağın sərhədi, qapısı, lövhəsi),
 *  walls (kamera üçün), parrot, flag, npcs, teachers
 */
export function buildSchool(roomDefs, schoolName) {
  const L = LAYOUT;
  const group = new THREE.Group();
  const colliders = [];
  const walls = [];
  const interactive = [];

  const box = (w, h, d, x, y, z, m, { collide = true, wall = false, shadow = true } = {}) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = shadow;
    b.receiveShadow = true;
    group.add(b);
    if (collide) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    if (wall) walls.push(b);
    return b;
  };
  const plane = (w, d, x, z, m, y = 0.01) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, y, z);
    p.receiveShadow = true;
    group.add(p);
    return p;
  };

  // ---------- Yer, səma ----------
  const grassMat = new THREE.MeshStandardMaterial({ map: T.grassTexture(), roughness: 1 });
  plane(160, 160, 0, -20, grassMat, 0);
  const pathMat = new THREE.MeshStandardMaterial({ map: T.pathTexture(), roughness: 0.95 });
  plane(3.2, 24, 0, 18, pathMat, 0.012);
  const yard = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.MeshStandardMaterial({ map: T.pathTexture(), roughness: 0.95 }));
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(0, 0.014, 13);
  yard.receiveShadow = true;
  group.add(yard);

  // ---------- Bina ölçüləri ----------
  const perSide = Math.ceil(roomDefs.length / 2);
  const corridorLen = perSide * L.roomW + 2;
  const back = L.front - corridorLen;
  const outerX = L.halfW + L.roomD;

  // Dəhliz döşəməsi
  const tileMat = new THREE.MeshStandardMaterial({ map: T.tileTexture(), roughness: 0.6 });
  tileMat.map.repeat.set(2, corridorLen / 3);
  plane(L.halfW * 2, corridorLen, 0, (L.front + back) / 2, tileMat, 0.02);
  const rug = plane(1.6, corridorLen - 2, 0, (L.front + back) / 2, mat('#E57373', { roughness: 1 }), 0.025);
  rug.receiveShadow = true;

  const outerMat = new THREE.MeshStandardMaterial({ map: T.brickTexture(), roughness: 0.9 });
  const innerMat = new THREE.MeshStandardMaterial({ map: T.plasterTexture(), roughness: 0.95 });
  const trimMat = mat('#FFFFFF');

  // ---------- Ön fasad ----------
  const facadeW = outerX * 2;
  const gap = L.doorW + 0.6;
  const sideW = (facadeW - gap) / 2;
  box(sideW, L.wallH + 1.2, 0.5, -(gap / 2 + sideW / 2), (L.wallH + 1.2) / 2, L.front, outerMat, { wall: true });
  box(sideW, L.wallH + 1.2, 0.5, gap / 2 + sideW / 2, (L.wallH + 1.2) / 2, L.front, outerMat, { wall: true });
  box(gap, 1.6, 0.5, 0, L.wallH + 0.4, L.front, outerMat, { collide: false, wall: true });
  // Giriş saçağı və sütunlar
  box(gap + 1.6, 0.2, 2.2, 0, 3.2, L.front + 1.2, mat('#FFFFFF'), { collide: false });
  for (const x of [-(gap / 2 + 0.5), gap / 2 + 0.5]) box(0.3, 3.2, 0.3, x, 1.6, L.front + 2.1, mat('#FAFAFA'));
  // Pəncərələr
  const winMat = mat('#90CAF9', { roughness: 0.15, metalness: 0.2 });
  for (const x of [-12, -8.5, -5.5, 5.5, 8.5, 12]) {
    box(1.8, 1.5, 0.08, x, 2.1, L.front + 0.29, winMat, { collide: false, shadow: false });
    box(2.0, 0.12, 0.2, x, 1.3, L.front + 0.32, trimMat, { collide: false, shadow: false });
  }
  // Dam
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2.6, facadeW + 1.2, 3, 1), mat('#C0504D', { flatShading: true }));
  roof.rotation.z = Math.PI / 2;
  roof.rotation.x = Math.PI;
  roof.scale.set(1, 1, 0.45);
  roof.position.set(0, L.wallH + 2.2, L.front - 0.3);
  roof.castShadow = true;
  group.add(roof);
  const sign = sprite('🏫 ' + schoolName, { w: 1024, h: 160, bg: '#FFFFFF', fg: '#00695C', font: 84 }, 7);
  sign.position.set(0, L.wallH + 1.5, L.front + 0.9);
  group.add(sign);

  // Arxa və yan xarici divarlar
  box(facadeW, L.wallH, 0.4, 0, L.wallH / 2, back, outerMat, { wall: true });
  for (const s of [-1, 1]) box(0.4, L.wallH, corridorLen, s * outerX, L.wallH / 2, (L.front + back) / 2, outerMat, { wall: true });

  // ---------- Otaqlar ----------
  const rooms = [];
  const woodMat = new THREE.MeshStandardMaterial({ map: T.woodFloorTexture(), roughness: 0.7 });
  const deskMat = mat('#D7A86E', { roughness: 0.6 });
  const legMat = mat('#90A4AE', { metalness: 0.4, roughness: 0.5 });

  roomDefs.forEach((def, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const idx = Math.floor(i / 2);
    const zc = L.front - 1 - L.roomW / 2 - idx * L.roomW;
    const z0 = zc - L.roomW / 2;
    const z1 = zc + L.roomW / 2;
    const xIn = side * L.halfW; // dəhliz divarı
    const xOut = side * outerX;
    const cx = (xIn + xOut) / 2;
    const color = new THREE.Color(def.color);

    // Döşəmə
    const f = plane(L.roomD, L.roomW, cx, zc, woodMat, 0.02);
    f.userData.room = def.id;
    // Divarın aşağı rəngli paneli
    const panelMat = mat(color.clone().lerp(new THREE.Color('#FFFFFF'), 0.45));

    // Dəhliz divarı (qapı yeri ilə)
    const seg = (L.roomW - L.doorW) / 2;
    for (const zz of [z0 + seg / 2, z1 - seg / 2]) {
      box(0.3, L.wallH, seg, xIn, L.wallH / 2, zz, innerMat, { wall: true });
      box(0.32, 1.0, seg, xIn, 0.5, zz, panelMat, { collide: false, wall: true });
    }
    box(0.3, L.wallH - 2.7, L.doorW, xIn, 2.7 + (L.wallH - 2.7) / 2, zc, innerMat, { collide: false, wall: true });
    // Qapı çərçivəsi və açıq qapı
    const frameMat = mat(def.color);
    box(0.4, 0.18, L.doorW + 0.3, xIn, 2.7, zc, frameMat, { collide: false });
    for (const zz of [zc - L.doorW / 2 - 0.08, zc + L.doorW / 2 + 0.08]) box(0.4, 2.7, 0.16, xIn, 1.35, zz, frameMat, { collide: false });
    const door = new THREE.Group();
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, L.doorW - 0.2), frameMat);
    leaf.position.set(0, 1.25, (L.doorW - 0.2) / 2);
    leaf.castShadow = true;
    door.add(leaf);
    door.position.set(xIn + side * 0.1, 0, zc - L.doorW / 2 + 0.1);
    door.rotation.y = Math.PI; // açıq, divara söykənib
    group.add(door);

    // Otaq arası divar (yalnız bir dəfə: hər otağın "z0" tərəfi + sonuncunun "z1")
    box(L.roomD, L.wallH, 0.3, cx, L.wallH / 2, z0, innerMat, { wall: true });
    if (idx === 0) box(L.roomD, L.wallH, 0.3, cx, L.wallH / 2, z1, innerMat, { wall: true });

    // Lövhə
    const boardX = xOut - side * 0.25;
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 2.1),
      new THREE.MeshStandardMaterial({ map: T.boardTexture(`${def.emoji} ${def.title}`, (def.lessons || []).map((l) => `${l.emoji} ${l.title}`)), roughness: 0.9 }),
    );
    board.position.set(boardX, 1.9, zc);
    board.rotation.y = -side * Math.PI / 2;
    board.userData.board = def.id;
    group.add(board);
    interactive.push(board);

    // Müəllim masası və müəllim
    const tdX = xOut - side * 2.2;
    box(1.0, 0.75, 2.0, tdX, 0.375, zc - 2.6, deskMat);
    const teacher = buildAvatar(TEACHERS[i % TEACHERS.length]);
    teacher.scale.setScalar(1.18);
    teacher.position.set(xOut - side * 1.3, 0, zc + 2.3);
    teacher.rotation.y = -side * Math.PI / 2;
    teacher.traverse((o) => (o.castShadow = true));
    teacher.userData.teacher = def.id;
    group.add(teacher);
    colliders.push({ minX: teacher.position.x - 0.35, maxX: teacher.position.x + 0.35, minZ: teacher.position.z - 0.35, maxZ: teacher.position.z + 0.35 });

    // Partalar (idman zalında yoxdur)
    if (def.id !== 'idman' && def.id !== 'musiqi') {
      for (let r = 0; r < 3; r++) {
        for (const dz of [-2.2, 2.2]) {
          const dx = xIn + side * (2.6 + r * 2.1);
          box(0.8, 0.08, 1.6, dx, 0.72, zc + dz, deskMat);
          for (const lz of [-0.7, 0.7]) box(0.06, 0.7, 0.06, dx, 0.35, zc + dz + lz, legMat, { collide: false });
          box(0.45, 0.06, 0.45, dx - side * 0.6, 0.45, zc + dz, mat(def.color), { collide: false });
          if (def.id === 'informatika') {
            const mon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.7), mat('#263238'));
            mon.position.set(dx + side * 0.2, 1.05, zc + dz);
            group.add(mon);
            const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42), new THREE.MeshBasicMaterial({ map: T.screenTexture('#29B6F6', '💻') }));
            scr.position.set(dx + side * 0.16, 1.05, zc + dz);
            scr.rotation.y = -side * Math.PI / 2;
            group.add(scr);
          }
        }
      }
    }

    // Plakatlar (yan divarlarda)
    const posters = POSTERS[def.id] || [];
    posters.forEach(([big, small, bg], k) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.38), new THREE.MeshStandardMaterial({ map: T.posterTexture(big, small, bg) }));
      const wallZ = k % 2 === 0 ? z0 + 0.17 : z1 - 0.17;
      p.position.set(cx + side * (k < 2 ? -1.8 : 1.6), 2.0, wallZ);
      p.rotation.y = k % 2 === 0 ? 0 : Math.PI;
      group.add(p);
    });

    // Fənnə uyğun əşyalar
    addProps(def.id, { group, box, side, xIn, xOut, zc, z0, z1, colliders });

    // Qapı üstündə lövhəcik
    const plate = sprite(`${def.emoji} ${def.title}`, { w: 720, h: 160, bg: def.color, fg: '#FFFFFF', font: 64 }, 2.6);
    plate.position.set(xIn - side * 0.9, 2.95, zc);
    group.add(plate);

    rooms.push({
      def,
      side,
      zc,
      bounds: { minX: Math.min(xIn, xOut), maxX: Math.max(xIn, xOut), minZ: z0, maxZ: z1 },
      door: new THREE.Vector3(xIn, 0, zc),
      corridor: new THREE.Vector3(0, 0, zc),
      center: new THREE.Vector3(cx, 0, zc),
      teacher,
      board,
    });
  });

  // ---------- Dəhliz bəzəkləri: şkaflar, bitkilər ----------
  for (let k = 0; k < perSide; k++) {
    for (const s of [-1, 1]) {
      const z = L.front - 1 - L.roomW / 2 - k * L.roomW;
      const zz = z + L.roomW / 2 - 1.0;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.5, 12), mat('#8D6E63'));
      pot.position.set(s * (L.halfW - 0.45), 0.25, zz);
      pot.castShadow = true;
      group.add(pot);
      const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), mat('#66BB6A', { flatShading: true }));
      plant.position.set(s * (L.halfW - 0.45), 0.85, zz);
      plant.castShadow = true;
      group.add(plant);
      colliders.push({ minX: s * (L.halfW - 0.45) - 0.35, maxX: s * (L.halfW - 0.45) + 0.35, minZ: zz - 0.35, maxZ: zz + 0.35 });
    }
  }

  // ---------- Tavan, lampalar, dam ----------
  const ceilTex = T.ceilingTexture();
  const lampMat = new THREE.MeshBasicMaterial({ color: '#FFFBEA' });
  const lampFrame = mat('#CFD8DC', { metalness: 0.3, roughness: 0.5 });
  const ceiling = (w, d, x, z) => {
    const t = ceilTex.clone();
    t.repeat.set(w / 1.2, d / 1.2);
    t.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 1, emissive: '#4A4A44', emissiveMap: t });
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    c.rotation.x = Math.PI / 2; // aşağı baxır
    c.position.set(x, L.wallH - 0.005, z);
    c.userData.ceiling = true;
    group.add(c);
  };
  const lamp = (x, z, alongZ = false) => {
    const [w, d] = alongZ ? [0.32, 1.3] : [1.3, 0.32];
    box(w + 0.08, 0.06, d + 0.08, x, L.wallH - 0.04, z, lampFrame, { collide: false, shadow: false });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lampMat);
    p.rotation.x = Math.PI / 2;
    p.position.set(x, L.wallH - 0.075, z);
    group.add(p);
  };
  const lights = [];
  // Dəhliz
  ceiling(L.halfW * 2, corridorLen, 0, (L.front + back) / 2);
  for (let z = L.front - 2.5; z > back + 1; z -= 3.5) lamp(0, z, true);
  lights.push({ x: 0, z: (L.front + back) / 2, corridor: true });
  // Otaqlar: hər otaqda 2 sıra x 3 lampa
  for (const r of rooms) {
    const cx = (r.bounds.minX + r.bounds.maxX) / 2;
    ceiling(L.roomD, L.roomW, cx, r.zc);
    // Otağın içində xarici divar suvaqlı olsun (kərpic yalnız çöldə)
    const xo = r.side * (L.halfW + L.roomD) - r.side * 0.21;
    const lin = new THREE.Mesh(new THREE.PlaneGeometry(L.roomW, L.wallH), innerMat);
    lin.position.set(xo, L.wallH / 2, r.zc);
    lin.rotation.y = -r.side * Math.PI / 2;
    lin.receiveShadow = true;
    group.add(lin);
    for (const dx of [-3, 0, 3]) for (const dz of [-2.2, 2.2]) lamp(cx + dx, r.zc + dz);
    r.light = new THREE.Vector3(cx, L.wallH - 0.4, r.zc);
  }
  const backLin = new THREE.Mesh(new THREE.PlaneGeometry(L.halfW * 2, L.wallH), innerMat);
  backLin.position.set(0, L.wallH / 2, back + 0.21);
  group.add(backLin);
  // Dam (çöldən baxanda): binanı örtür
  const roofMat = mat('#90A4AE', { roughness: 0.9 });
  box(facadeW + 0.6, 0.3, corridorLen + 0.6, 0, L.wallH + 0.15, (L.front + back) / 2, roofMat, { collide: false });
  for (const s of [-1, 1]) box(0.25, 0.5, corridorLen + 0.6, s * (outerX + 0.2), L.wallH + 0.45, (L.front + back) / 2, trimMat, { collide: false });
  box(facadeW + 0.6, 0.5, 0.25, 0, L.wallH + 0.45, back - 0.2, trimMat, { collide: false });

  // ---------- Həyət ----------
  for (const [x, z, s] of [[-9, 12, 1.2], [9, 12, 1.1], [-14, 19, 1.4], [13, 20, 1.3], [-6, 25, 1], [7, 26, 1.2], [-18, 9, 1.3], [18, 9, 1.2], [-20, 24, 1.5], [21, 25, 1.4]]) {
    group.add(tree(x, z, s));
    colliders.push({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3 });
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7, 8), mat('#B0BEC5', { metalness: 0.6, roughness: 0.3 }));
  pole.position.set(4.5, 3.5, 10);
  pole.castShadow = true;
  group.add(pole);
  colliders.push({ minX: 4.3, maxX: 4.7, minZ: 9.8, maxZ: 10.2 });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2, 1, 14, 1), new THREE.MeshStandardMaterial({ map: T.flagTexture(), side: THREE.DoubleSide }));
  flag.position.set(5.52, 6.4, 10);
  flag.castShadow = true;
  group.add(flag);
  for (const x of [-4.2, 4.2]) {
    box(1.8, 0.1, 0.55, x, 0.48, 16, mat('#A1887F'));
    for (const dx of [-0.75, 0.75]) box(0.1, 0.48, 0.45, x + dx, 0.24, 16, mat('#6D4C41'), { collide: false });
  }
  // Hasar (sərhəd)
  const fenceMat = mat('#FFFFFF');
  for (let x = -26; x <= 26; x += 2) box(0.12, 0.9, 0.12, x, 0.45, 31, fenceMat, { collide: false });
  box(52, 0.08, 0.06, 0, 0.75, 31, fenceMat, { collide: false });
  colliders.push({ minX: -60, maxX: 60, minZ: 30.6, maxZ: 40 });
  colliders.push({ minX: -60, maxX: -26, minZ: L.front, maxZ: 40 });
  colliders.push({ minX: 26, maxX: 60, minZ: L.front, maxZ: 40 });
  colliders.push({ minX: -60, maxX: -outerX, minZ: -200, maxZ: L.front });
  colliders.push({ minX: outerX, maxX: 60, minZ: -200, maxZ: L.front });

  // Tutuquşu maskotu
  const parrot = buildParrot();
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 12), mat('#8D6E63'));
  stand.position.set(-2.4, 0.5, 8.6);
  stand.castShadow = true;
  group.add(stand);
  parrot.position.set(-2.4, 1, 8.6);
  group.add(parrot);
  colliders.push({ minX: -2.8, maxX: -2.0, minZ: 8.2, maxZ: 9.0 });

  // Həyətdə gəzən şagirdlər
  const npcLooks = [
    { hair: 'ponytail', hairColor: '#6D4C41', shirt: '#EC407A', pants: '#5C6BC0', shoes: '#FFFFFF', accessory: 'bow' },
    { hair: 'spiky', hairColor: '#1B1B1B', shirt: '#FFCA28', pants: '#37474F', shoes: '#EF5350', skin: '#E0AC69' },
    { hair: 'curly', hairColor: '#3B2219', shirt: '#66BB6A', pants: '#455A64', shoes: '#42A5F5', skin: '#C68642', accessory: 'cap' },
  ];
  const npcs = npcLooks.map((look, k) => {
    const a = buildAvatar(look);
    a.traverse((o) => (o.castShadow = true));
    a.position.set(-8 + k * 8, 0, 20 - k * 2);
    a.userData.target = a.position.clone();
    a.userData.wait = 1 + k;
    group.add(a);
    return a;
  });

  const merged = mergeStatic(group, walls, interactive);
  return { group, colliders, walls: merged, rooms, parrot, flag, npcs, interactive, back, outerX, lights };
}

const POSTERS = {
  nitq: [['🦜', 'Danış!', '#E0F2F1'], ['👄', 'A-O-U', '#FFF3E0'], ['🗣️', 'Səslər', '#E3F2FD'], ['🎵', 'Ritm', '#FCE4EC']],
  azdili: [['Aa', 'Əlifba', '#FFEBEE'], ['Bb Cc', 'Hərflər', '#FFF8E1'], ['📖', 'Oxu', '#E8F5E9'], ['✍️', 'Yaz', '#E3F2FD']],
  riyaziyyat: [['1 2 3', 'Say', '#E3F2FD'], ['➕➖', 'Hesabla', '#FFF3E0'], ['×', 'Vurma', '#E8F5E9'], ['🔷', 'Fiqurlar', '#F3E5F5']],
  ingilis: [['ABC', 'English', '#EDE7F6'], ['👋', 'Hello!', '#FFF8E1'], ['🍎', 'Apple', '#FFEBEE'], ['🐱', 'Cat', '#E0F7FA']],
  heyat: [['🌍', 'Dünya', '#E8F5E9'], ['☀️🌧️', 'Hava', '#E3F2FD'], ['🌱', 'Təbiət', '#F1F8E9'], ['🚦', 'Yol', '#FFF3E0']],
  informatika: [['💻', 'Kompüter', '#ECEFF1'], ['🧩', 'Məntiq', '#E3F2FD'], ['🖱️', 'Siçan', '#F3E5F5'], ['⌨️', 'Klaviatura', '#FFF8E1']],
  musiqi: [['🎵', 'Do Re Mi', '#FCE4EC'], ['🎹', 'Piano', '#F3E5F5'], ['🥁', 'Ritm', '#FFF3E0'], ['🎻', 'Skripka', '#E8EAF6']],
  resm: [['🎨', 'Rənglər', '#FFF3E0'], ['🖍️', 'Çək', '#FCE4EC'], ['🌈', 'Göy qurşağı', '#E3F2FD'], ['🖼️', 'Sərgi', '#F1F8E9']],
  idman: [['⚽', 'Futbol', '#E8F5E9'], ['🤸', 'Gimnastika', '#FFF3E0'], ['🏃', 'Qaç', '#E3F2FD'], ['🏀', 'Basketbol', '#FBE9E7']],
};

function addProps(id, { group, box, side, xIn, xOut, zc, z1 }) {
  const m = (c, o) => mat(c, o);
  if (id === 'heyat') {
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 16), m('#42A5F5'));
    globe.position.set(xOut - side * 2.2, 1.15, zc - 2.9);
    group.add(globe);
    const land = new THREE.Mesh(new THREE.SphereGeometry(0.355, 12, 8, 0, 2, 0.6, 1.4), m('#66BB6A'));
    land.position.copy(globe.position);
    group.add(land);
    for (const dz of [-4, 4]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.5, 12), m('#8D6E63'));
      pot.position.set(xOut - side * 0.6, 0.25, zc + dz);
      group.add(pot);
      const pl = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 8), m('#43A047', { flatShading: true }));
      pl.position.set(xOut - side * 0.6, 1.1, zc + dz);
      group.add(pl);
    }
  } else if (id === 'riyaziyyat') {
    // Çötkə (abak)
    const ax = xOut - side * 2.2;
    box(0.1, 0.9, 1.4, ax, 1.2, zc - 2.6, m('#8D6E63'), { collide: false });
    const colors = ['#E53935', '#FDD835', '#43A047', '#1E88E5', '#8E24AA'];
    colors.forEach((c, r) => {
      for (let k = 0; k < 6; k++) {
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m(c));
        bead.position.set(ax, 0.95 + r * 0.13, zc - 3.1 + k * 0.13);
        group.add(bead);
      }
    });
  } else if (id === 'musiqi') {
    // Piano
    const px = xOut - side * 2.5;
    box(1.2, 1.1, 2.6, px, 0.55, zc - 2.4, m('#212121', { roughness: 0.3 }));
    box(0.5, 0.05, 2.4, px - side * 0.8, 0.85, zc - 2.4, m('#FAFAFA'), { collide: false });
    // Baraban
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 20), m('#E53935'));
    drum.position.set(xIn + side * 4, 0.3, zc + 2);
    group.add(drum);
    // Ksilofon
    const xx = xIn + side * 4.5;
    for (let k = 0; k < 8; k++) {
      box(0.25, 0.06, 0.9 - k * 0.06, xx + side * (k * 0.3 - 1), 0.75, zc - 1, m(['#EF5350', '#FF9800', '#FFEB3B', '#66BB6A', '#26C6DA', '#42A5F5', '#7E57C2', '#EC407A'][k]), { collide: false });
    }
    box(2.6, 0.7, 1, xx + side * 0.05, 0.35, zc - 1, m('#8D6E63'));
  } else if (id === 'resm') {
    for (const dz of [-3.2, 3.2]) {
      const ex = xOut - side * 1.6;
      for (const lz of [-0.4, 0.4]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6), m('#8D6E63'));
        leg.position.set(ex, 0.9, zc + dz + lz);
        leg.rotation.x = lz > 0 ? -0.15 : 0.15;
        group.add(leg);
      }
      const canvasM = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.8), new THREE.MeshStandardMaterial({ map: T.posterTexture('🌈', ''), side: THREE.DoubleSide }));
      canvasM.position.set(ex - side * 0.08, 1.35, zc + dz);
      canvasM.rotation.y = -side * Math.PI / 2;
      group.add(canvasM);
    }
  } else if (id === 'idman') {
    // Döşək və top
    box(3, 0.12, 2, xIn + side * 5.5, 0.06, zc + 2.5, m('#42A5F5'), { collide: false });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), m('#FF7043'));
    ball.position.set(xIn + side * 4, 0.3, zc - 2);
    ball.castShadow = true;
    group.add(ball);
    // Basketbol halqası
    const hx = xOut - side * 0.3;
    box(0.1, 1.0, 1.4, hx, 2.9, zc - 3.2, m('#FFFFFF'), { collide: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 8, 20), m('#FF5722'));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(hx - side * 0.4, 2.6, zc - 3.2);
    group.add(ring);
  } else if (id === 'nitq') {
    // Böyük güzgü və hərf kubları
    const mirror = new THREE.Mesh(new THREE.CircleGeometry(0.6, 32), m('#E3F2FD', { metalness: 0.9, roughness: 0.05 }));
    mirror.position.set(xOut - side * 0.27, 1.6, zc - 3.6);
    mirror.rotation.y = -side * Math.PI / 2;
    group.add(mirror);
    ['#EF5350', '#FFCA28', '#66BB6A', '#42A5F5'].forEach((c, k) => box(0.35, 0.35, 0.35, xOut - side * 2.2, 0.93 + (k % 2) * 0.36, zc - 3.2 + Math.floor(k / 2) * 0.4, m(c), { collide: false }));
  } else if (id === 'azdili' || id === 'ingilis') {
    // Kitab rəfi
    const sx = xIn + side * 0.4;
    box(0.5, 2, 2.4, sx, 1, z1 - 2, m('#8D6E63'));
    const bookColors = ['#E53935', '#1E88E5', '#43A047', '#FDD835', '#8E24AA', '#FB8C00'];
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 8; k++) {
        box(0.32, 0.4, 0.18, sx + side * 0.05, 0.45 + r * 0.6, z1 - 3 + k * 0.25, m(bookColors[(k + r) % 6]), { collide: false, shadow: false });
      }
    }
  }
}

/**
 * Zəif cihazlar üçün: tərpənməyən sadə qutu və müstəviləri materiala görə
 * birləşdirir. Yüzlərlə çəkiliş (draw call) bir neçə onluğa düşür.
 * Qaytarır: kamera şüası üçün divar meşləri (birləşdirilmiş).
 */
function mergeStatic(group, walls, interactive) {
  const wallSet = new Set(walls);
  const skip = new Set(interactive);
  const buckets = new Map();
  for (const o of [...group.children]) {
    if (!o.isMesh || skip.has(o) || Object.keys(o.userData).some((k) => k !== 'ceiling')) continue;
    const g = o.geometry;
    if (!(g.type === 'BoxGeometry' || g.type === 'PlaneGeometry') || Array.isArray(o.material)) continue;
    const key = `${o.material.uuid}|${wallSet.has(o) ? 'w' : 's'}|${o.castShadow ? 1 : 0}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  }
  const mergedWalls = [];
  for (const [key, list] of buckets) {
    if (list.length < 2 && !key.includes('|w|')) continue;
    const geos = list.map((o) => {
      o.updateMatrix();
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrix);
      return g;
    });
    const geo = mergeGeometries(geos, false);
    if (!geo) continue;
    const m = new THREE.Mesh(geo, list[0].material);
    m.castShadow = list[0].castShadow;
    m.receiveShadow = true;
    for (const o of list) {
      group.remove(o);
      o.geometry.dispose();
    }
    group.add(m);
    if (key.includes('|w|')) mergedWalls.push(m);
  }
  return mergedWalls;
}

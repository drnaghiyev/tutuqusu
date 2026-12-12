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
  floorH: 3.55, // mərtəbə (divar + döşəmə qalınlığı)
  stair: 5, // dəhlizin sonunda pilləkən zalı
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
function makeTools(group, colliders, walls) {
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
  return { box, plane };
}

export function buildSchool(floorDefs, schoolName, courtDefs = []) {
  // Köhnə çağırış: yalnız otaq siyahısı
  if (floorDefs.length && !floorDefs[0].rooms) floorDefs = [{ title: '', rooms: floorDefs }];
  const nF = floorDefs.length;
  const L = LAYOUT;
  const group = new THREE.Group();
  const colliders = [];
  const walls = [];
  const interactive = [];

  const { box, plane } = makeTools(group, colliders, walls);

  // ---------- Yer, səma ----------
  const grassMat = new THREE.MeshStandardMaterial({ map: T.grassTexture(), roughness: 1 });
  plane(220, 220, 0, -10, grassMat, 0);
  const pathMat = new THREE.MeshStandardMaterial({ map: T.pathTexture(), roughness: 0.95 });
  plane(3.2, 54, 0, 33, pathMat, 0.012);
  const yard = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.MeshStandardMaterial({ map: T.pathTexture(), roughness: 0.95 }));
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(0, 0.014, 13);
  yard.receiveShadow = true;
  group.add(yard);

  // ---------- Bina ölçüləri ----------
  const perSide = Math.max(1, ...floorDefs.map((f) => Math.ceil(f.rooms.length / 2)));
  const corridorLen = perSide * L.roomW + 2 + L.stair;
  const FH = L.floorH;
  const TOP = (nF - 1) * FH + L.wallH; // binanın hündürlüyü
  const back = L.front - corridorLen;
  const outerX = L.halfW + L.roomD;

  const outerMat = new THREE.MeshStandardMaterial({ map: T.brickTexture(), roughness: 0.9 });
  const innerMat = new THREE.MeshStandardMaterial({ map: T.plasterTexture(), roughness: 0.95 });
  const trimMat = mat('#FFFFFF');

  // ---------- Ön fasad ----------
  const facadeW = outerX * 2;
  const gap = L.doorW + 0.6;
  const sideW = (facadeW - gap) / 2;
  box(sideW, TOP + 1.2, 0.5, -(gap / 2 + sideW / 2), (TOP + 1.2) / 2, L.front, outerMat, { wall: true });
  box(sideW, TOP + 1.2, 0.5, gap / 2 + sideW / 2, (TOP + 1.2) / 2, L.front, outerMat, { wall: true });
  box(gap, TOP + 1.2 - 2.8, 0.5, 0, 2.8 + (TOP + 1.2 - 2.8) / 2, L.front, outerMat, { collide: false, wall: true });
  // Giriş saçağı və sütunlar
  box(gap + 1.6, 0.2, 2.2, 0, 3.2, L.front + 1.2, mat('#FFFFFF'), { collide: false });
  for (const x of [-(gap / 2 + 0.5), gap / 2 + 0.5]) box(0.3, 3.2, 0.3, x, 1.6, L.front + 2.1, mat('#FAFAFA'));
  // Pəncərələr
  const winMat = mat('#90CAF9', { roughness: 0.15, metalness: 0.2 });
  for (let fi = 0; fi < nF; fi++) {
    const xs = fi === 0 ? [-12, -8.5, -5.5, 5.5, 8.5, 12] : [-12, -8.5, -5.5, 0, 5.5, 8.5, 12];
    for (const x of xs) {
      box(1.8, 1.5, 0.08, x, 2.1 + fi * FH, L.front + 0.29, winMat, { collide: false, shadow: false });
      box(2.0, 0.12, 0.2, x, 1.3 + fi * FH, L.front + 0.32, trimMat, { collide: false, shadow: false });
    }
    // Mərtəbələr arası zolaq
    if (fi > 0) box(facadeW + 0.1, 0.25, 0.12, 0, fi * FH - 0.15, L.front + 0.3, trimMat, { collide: false, shadow: false });
  }
  // Dam
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2.6, facadeW + 1.2, 3, 1), mat('#C0504D', { flatShading: true }));
  roof.rotation.z = Math.PI / 2;
  roof.rotation.x = Math.PI;
  roof.scale.set(1, 1, 0.45);
  roof.position.set(0, TOP + 2.2, L.front - 0.3);
  roof.castShadow = true;
  group.add(roof);
  const sign = sprite('🏫 ' + schoolName, { w: 1024, h: 160, bg: '#FFFFFF', fg: '#00695C', font: 84 }, 7);
  sign.position.set(0, TOP + 1.5, L.front + 0.9);
  group.add(sign);

  // Arxa və yan xarici divarlar
  box(facadeW, TOP, 0.4, 0, TOP / 2, back, outerMat, { wall: true });
  for (const s of [-1, 1]) box(0.4, TOP, corridorLen, s * outerX, TOP / 2, (L.front + back) / 2, outerMat, { wall: true });

  // Dam (çöldən baxanda): binanı örtür
  const roofMat = mat('#90A4AE', { roughness: 0.9 });
  box(facadeW + 0.6, 0.3, corridorLen + 0.6, 0, TOP + 0.15, (L.front + back) / 2, roofMat, { collide: false });
  for (const s of [-1, 1]) box(0.25, 0.5, corridorLen + 0.6, s * (outerX + 0.2), TOP + 0.45, (L.front + back) / 2, trimMat, { collide: false });
  box(facadeW + 0.6, 0.5, 0.25, 0, TOP + 0.45, back - 0.2, trimMat, { collide: false });

  // ================= Mərtəbələr =================
  const floors = [];
  const allRooms = [];
  floorDefs.forEach((fdef, fi) => {
    const fg = new THREE.Group();
    fg.position.y = fi * FH;
    group.add(fg);
    const fcol = [];
    const fwalls = [];
    const fseats = [];
    {
      // Bu blokda box/plane/group mərtəbənin öz qrupuna yazır
      const group = fg;
      const colliders = fcol;
      const walls = fwalls;
      const { box, plane } = makeTools(fg, fcol, fwalls);
      const roomDefs = fdef.rooms;
  // Dəhliz döşəməsi
  const tileMat = new THREE.MeshStandardMaterial({ map: T.tileTexture(), roughness: 0.6 });
  tileMat.map.repeat.set(2, corridorLen / 3);
  const zS = back + L.stair; // pilləkən zalının ön sərhədi
  if (fi > 0) {
    // Sağ yarıda aşağı düşən pilləkən var: döşəmə orada kəsilir
    plane(L.halfW * 2, L.front - zS, 0, (L.front + zS) / 2, tileMat, 0.02);
    plane(L.halfW, L.stair, -L.halfW / 2, back + L.stair / 2, tileMat, 0.02);
  } else plane(L.halfW * 2, corridorLen, 0, (L.front + back) / 2, tileMat, 0.02);
  const rug = plane(1.6, L.front - 1 - zS, 0, (L.front - 1 + zS) / 2, mat('#E57373', { roughness: 1 }), 0.025);
  rug.receiveShadow = true;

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
      box(0.32, 1.0, seg - 0.04, xIn, 0.5, zz, panelMat, { collide: false, wall: true });
    }
    box(0.3, L.wallH - 2.7, L.doorW, xIn, 2.7 + (L.wallH - 2.7) / 2, zc, innerMat, { collide: false, wall: true });
    // Qapı çərçivəsi və açıq qapı
    const frameMat = mat(def.color);
    box(0.38, 0.2, L.doorW + 0.32, xIn, 2.74, zc, frameMat, { collide: false });
    // Çərçivə dirəkləri divarın ucunu bir az örtür (səthlər üst-üstə düşüb titrəməsin)
    for (const sgn of [-1, 1]) box(0.38, 2.74, 0.18, xIn, 1.37, zc + sgn * (L.doorW / 2 + 0.05), frameMat, { collide: false });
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
    if (def.canteen) teacher.position.x = xOut - side * 0.55; // aşpaz bufetin arxasında
    teacher.rotation.y = -side * Math.PI / 2;
    teacher.traverse((o) => (o.castShadow = true));
    teacher.userData.teacher = def.id;
    group.add(teacher);
    colliders.push({ minX: teacher.position.x - 0.35, maxX: teacher.position.x + 0.35, minZ: teacher.position.z - 0.35, maxZ: teacher.position.z + 0.35 });

    // Partalar (idman zalında yoxdur)
    if (def.canteen) {
      // Yeməkxana: uzun masalar, boşqablar, bufet piştaxtası
      const plateMat = mat('#FAFAFA', { roughness: 0.4 });
      const foodMats = [mat('#FFB74D'), mat('#E53935'), mat('#8BC34A'), mat('#FFF176')];
      for (const tz of [-2.4, 2.4]) {
        const tx = xIn + side * 4.6;
        box(4.2, 0.08, 1.1, tx, 0.74, zc + tz, deskMat);
        for (const lx of [-1.9, 1.9]) box(0.08, 0.72, 0.9, tx + lx, 0.36, zc + tz, legMat, { collide: false });
        for (let k = 0; k < 4; k++) {
          const sx = tx - 1.5 + k * 1.0;
          for (const sz of [-0.85, 0.85]) {
            box(0.42, 0.06, 0.42, sx, 0.45, zc + tz + sz, mat(def.color), { collide: false });
            fseats.push(new THREE.Vector3(sx, 0.48 + fi * FH, zc + tz + sz));
            const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.03, 16), plateMat);
            plate.position.set(sx, 0.8, zc + tz + sz * 0.38);
            group.add(plate);
            const food = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), foodMats[(k + (sz > 0 ? 1 : 0)) % foodMats.length]);
            food.position.set(sx, 0.85, zc + tz + sz * 0.38);
            group.add(food);
          }
        }
      }
      // Bufet
      const cx2 = xOut - side * 1.4;
      box(1.0, 1.0, 5.0, cx2, 0.5, zc, mat('#A1887F'));
      box(1.1, 0.06, 5.1, cx2, 1.03, zc, mat('#ECEFF1'));
      for (let k = 0; k < 6; k++) {
        const it = new THREE.Mesh(k % 2 ? new THREE.CylinderGeometry(0.07, 0.06, 0.14, 10) : new THREE.SphereGeometry(0.09, 10, 8), k % 2 ? mat('#8D6E63') : foodMats[k % foodMats.length]);
        it.position.set(cx2, 1.13, zc - 2 + k * 0.8);
        group.add(it);
      }
    } else if (def.id !== 'idman' && def.id !== 'musiqi') {
      for (let r = 0; r < 3; r++) {
        for (const dz of [-2.2, 2.2]) {
          const dx = xIn + side * (2.6 + r * 2.1);
          box(0.8, 0.08, 1.6, dx, 0.72, zc + dz, deskMat);
          for (const lz of [-0.7, 0.7]) box(0.06, 0.7, 0.06, dx, 0.35, zc + dz + lz, legMat, { collide: false });
          // Uşağın öz sinfində hər partada iki şagird oturur
          for (const cz of def.home ? [-0.4, 0.4] : [0]) {
            box(0.45, 0.06, 0.42, dx - side * 0.6, 0.45, zc + dz + cz, mat(def.color), { collide: false });
            fseats.push(new THREE.Vector3(dx - side * 0.6, 0.48 + fi * FH, zc + dz + cz));
          }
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

  // Bu mərtəbədə otaq olmayan yerlər: düz dəhliz divarı (boşluq görünməsin)
  for (let i = roomDefs.length; i < perSide * 2; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const zc = L.front - 1 - L.roomW / 2 - Math.floor(i / 2) * L.roomW;
    box(0.3, L.wallH, L.roomW, side * (L.halfW + 0.15), L.wallH / 2, zc, innerMat, { wall: true });
  }

  // Pilləkən zalının yan divarları (çöl görünməsin)
  for (const sx of [-1, 1]) box(0.3, L.wallH, L.stair + 1, sx * (L.halfW + 0.15), L.wallH / 2, back + (L.stair + 1) / 2, innerMat, { wall: true });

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
  if (fi < nF - 1) {
    // Pilləkən zalının üstü açıqdır: tavan bir mərtəbə yuxarıdadır
    ceiling(L.halfW * 2, L.front - zS, 0, (L.front + zS) / 2);
    const shaftMat = mat('#ECEFF1', { roughness: 0.95 });
    const yS = L.wallH + FH / 2;
    for (const sx of [-1, 1]) box(0.2, FH, L.stair, sx * (L.halfW - 0.1), yS, back + L.stair / 2, shaftMat, { collide: false, shadow: false });
    box(L.halfW * 2, FH, 0.2, 0, yS, back + 0.1, shaftMat, { collide: false, shadow: false });
    box(L.halfW * 2, 0.6, 0.2, 0, L.wallH + 0.3, zS, shaftMat, { collide: false, shadow: false });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(L.halfW * 2, L.stair), shaftMat);
    top.rotation.x = Math.PI / 2;
    top.position.set(0, L.wallH + FH - 0.01, back + L.stair / 2);
    group.add(top);
  } else ceiling(L.halfW * 2, corridorLen, 0, (L.front + back) / 2);
  for (let z = L.front - 2.5; z > (fi < nF - 1 ? zS + 0.8 : back + 1); z -= 3.5) lamp(0, z, true);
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

      // Yuxarı mərtəbələrdə ön qapı yoxdur
      if (fi > 0) fcol.push({ minX: -L.halfW, maxX: L.halfW, minZ: L.front - 0.3, maxZ: L.front + 0.5 });
      // ---------- Pilləkən ----------
      const stairMat = mat('#B0BEC5', { roughness: 0.8 });
      const railMat = mat('#546E7A', { metalness: 0.5, roughness: 0.4 });
      const z0s = back + L.stair;
      if (fi < nF - 1) {
        const n = 10;
        for (let k = 0; k < n; k++) {
          const h = (k + 1) * (L.wallH / n);
          box(L.halfW - 0.3, h, 0.42, -L.halfW / 2 - 0.1, h / 2, z0s - 0.8 - k * 0.42, stairMat, { collide: false });
        }
      }
      if (fi > 0) {
        // Aşağı düşən pilləkən (sağ yarı)
        const n = 10;
        const sh = FH / n;
        for (let k = 0; k < n; k++) {
          const topY = -(k + 1) * sh;
          const h = FH + topY;
          if (h > 0.02) box(L.halfW - 0.3, h, 0.42, L.halfW / 2 + 0.1, -FH + h / 2, z0s - 0.8 - k * 0.42, stairMat, { collide: false });
        }
        const pitMat = mat('#CFD8DC', { roughness: 0.95 });
        plane(L.halfW, L.stair, L.halfW / 2, back + L.stair / 2, tileMat, -FH + 0.02);
        box(0.2, FH, L.stair, L.halfW - 0.1, -FH / 2, back + L.stair / 2, pitMat, { collide: false, shadow: false });
        box(L.halfW, FH, 0.2, L.halfW / 2, -FH / 2, back + 0.1, pitMat, { collide: false, shadow: false });
        const dn = sprite('⬇️ Aşağı', { w: 480, h: 150, bg: '#455A64', fg: '#FFFFFF', font: 60 }, 1.6);
        dn.position.set(L.halfW / 2, 1.9, z0s - 0.4);
        group.add(dn);
      }
      if (fi < nF - 1) {
        const up = sprite('⬆️ Yuxarı', { w: 480, h: 150, bg: '#2E7D32', fg: '#FFFFFF', font: 60 }, 1.6);
        up.position.set(-L.halfW / 2, 1.9, z0s - 0.4);
        group.add(up);
      }
      box(0.08, 1.0, L.stair - 1, 0, 0.5, back + L.stair / 2, railMat, { collide: false });
      const sg = sprite(`🪜 ${fi + 1}-ci mərtəbə`, { w: 720, h: 160, bg: '#455A64', fg: '#FFFFFF', font: 60 }, 2.8);
      sg.position.set(0, L.wallH - 0.6, z0s + 0.2);
      group.add(sg);
      for (const r of rooms) {
        r.floor = fi;
        if (r.light) r.light.y += fi * FH;
        allRooms.push(r);
      }
    }
    const fw = mergeStatic(fg, fwalls, interactive);
    floors.push({ group: fg, colliders: fcol, walls: fw, seats: fseats, pickables: fg.children.filter((o) => o.userData.pick), rooms: allRooms.filter((r) => r.floor === fi), title: fdef.title, emoji: fdef.emoji, need: fdef.need || 0 });
  });

  // ---------- Həyət ----------
  for (const [x, z, s] of [[-9, 12, 1.2], [9, 12, 1.1], [-8, 30, 1.2], [8, 32, 1.1], [-8, 50, 1.3], [8, 52, 1.2], [-47, 9, 1.4], [47, 9, 1.3], [-47, 54, 1.5], [47, 54, 1.4], [-30, 56, 1.3], [30, 56, 1.3], [-24, 9, 1.1], [24, 8, 1.2]]) {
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
  flag.userData.keep = true;
  flag.castShadow = true;
  group.add(flag);
  for (const x of [-4.2, 4.2]) {
    box(1.8, 0.1, 0.55, x, 0.48, 16, mat('#A1887F'));
    for (const dx of [-0.75, 0.75]) box(0.1, 0.48, 0.45, x + dx, 0.24, 16, mat('#6D4C41'), { collide: false });
  }
  // Hasar (sərhəd)
  const fenceMat = mat('#FFFFFF');
  for (let x = -50; x <= 50; x += 2) if (Math.abs(x) > 2) box(0.12, 0.9, 0.12, x, 0.45, 60, fenceMat, { collide: false });
  for (const s of [-1, 1]) {
    box(48, 0.08, 0.06, s * 26, 0.75, 60, fenceMat, { collide: false });
    for (let z = L.front + 1; z <= 60; z += 2) box(0.12, 0.9, 0.12, s * 50, 0.45, z, fenceMat, { collide: false });
    box(0.06, 0.08, 60 - L.front, s * 50, 0.75, (60 + L.front) / 2, fenceMat, { collide: false });
    box(0.3, 1.8, 0.3, s * 2.2, 0.9, 60, mat('#8D6E63'), { collide: false });
  }
  colliders.push({ minX: -90, maxX: 90, minZ: 59.6, maxZ: 80 });
  colliders.push({ minX: -90, maxX: -49.6, minZ: L.front, maxZ: 80 });
  colliders.push({ minX: 49.6, maxX: 90, minZ: L.front, maxZ: 80 });
  colliders.push({ minX: -90, maxX: -outerX, minZ: -200, maxZ: L.front });
  colliders.push({ minX: outerX, maxX: 90, minZ: -200, maxZ: L.front });

  // Tutuquşu maskotu
  const parrot = buildParrot();
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 12), mat('#8D6E63'));
  stand.position.set(-2.4, 0.5, 8.6);
  stand.castShadow = true;
  group.add(stand);
  parrot.position.set(-2.4, 1, 8.6);
  group.add(parrot);
  colliders.push({ minX: -2.8, maxX: -2.0, minZ: 8.2, maxZ: 9.0 });

  // Həyətdə gəzən şagirdlər: cüt-cüt gəzir, bir-birinə sual verirlər
  const npcLooks = [
    { hair: 'ponytail', hairColor: '#6D4C41', shirt: '#EC407A', pants: '#5C6BC0', shoes: '#FFFFFF', accessory: 'bow' },
    { hair: 'spiky', hairColor: '#1B1B1B', shirt: '#FFCA28', pants: '#37474F', shoes: '#EF5350', skin: '#E0AC69' },
    { hair: 'curly', hairColor: '#3B2219', shirt: '#66BB6A', pants: '#455A64', shoes: '#42A5F5', skin: '#C68642', accessory: 'cap' },
    { hair: 'long', hairColor: '#A1887F', shirt: '#29B6F6', pants: '#283593', shoes: '#FFEB3B' },
    { hair: 'short', hairColor: '#4E342E', shirt: '#FF7043', pants: '#424242', shoes: '#FFFFFF', skin: '#F1C27D' },
    { hair: 'ponytail', hairColor: '#212121', shirt: '#AB47BC', pants: '#5D4037', shoes: '#26A69A', skin: '#8D5524', accessory: 'bow' },
  ];
  const npcAreas = [[-38, -20, 18, 44], [16, 28, 12, 28], [-10, 10, 10, 56]];
  const npcs = npcLooks.map((look, k) => {
    const a = buildAvatar(look);
    a.traverse((o) => (o.castShadow = true));
    const pair = k >> 1;
    const [x0, x1, z0, z1] = npcAreas[pair];
    a.position.set((x0 + x1) / 2 + (k & 1) * 1.3, 0, (z0 + z1) / 2);
    a.userData.area = npcAreas[pair];
    a.userData.pair = pair;
    a.userData.lead = (k & 1) === 0;
    a.userData.target = a.position.clone();
    a.userData.wait = 1 + k;
    group.add(a);
    return a;
  });
  npcs.forEach((n, k) => (n.userData.partner = npcs[k ^ 1]));

  const goals = [];
  const hoops = [];
  const courts = addCourts(courtDefs, { group, box, plane, colliders, goals, hoops });
  // Həyətdə əlavə oyuncaqlar: götürmək, atmaq üçün
  const toys = [
    ['#E53935', 0.25, 3.5, 9.5, 'Qırmızı top'],
    ['#1E88E5', 0.25, -4, 22, 'Mavi top'],
    ['#FDD835', 0.18, 5, 27, 'Sarı top'],
  ];
  for (const [c, r, x, z, name] of toys) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat(c, { roughness: 0.5 }));
    b.position.set(x, r, z);
    b.castShadow = true;
    b.userData.pick = { name, r, kick: true };
    group.add(b);
  }
  // Oturmaq üçün yerlər (skamyalar)
  const seats = [[-4.2, 16], [4.2, 16]].map(([x, z]) => new THREE.Vector3(x, 0.5, z));
  const pickables = group.children.filter((o) => o.userData.pick);
  const merged = mergeStatic(group, walls, interactive);
  return { group, colliders, walls: merged, floors, rooms: allRooms, courts, parrot, flag, npcs, interactive, back, outerX, FH, stairZ: back + L.stair, pickables, goals, hoops, seats };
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
    ball.userData.pick = { name: 'Top', r: 0.3, kick: true };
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
    // Bütün sadə formalar (qutu, kürə, silindr...) birləşdirilir
    if (Array.isArray(o.material) || !g.attributes.normal || !g.attributes.uv) continue;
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

/** Ağ xətt (meydança nişanı). */
function line(group, w, d, x, z, y = 0.03) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), LINE_MAT);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  group.add(m);
}
const LINE_MAT = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

function outline(group, cx, cz, w, d, t = 0.12) {
  line(group, w, t, cx, cz - d / 2);
  line(group, w, t, cx, cz + d / 2);
  line(group, t, d, cx - w / 2, cz);
  line(group, t, d, cx + w / 2, cz);
}

// Həyətdəki meydançaların yeri: [mərkəz x, mərkəz z, en (x), uzunluq (z), rəng]
const COURTS = {
  futbol: [-29, 31, 26, 36, '#4CAF50'],
  basketbol: [22, 20, 14, 22, '#D84315'],
  voleybol: [22, 46, 14, 20, '#FBC02D'],
  tennis: [41, 31, 12, 34, '#1E88E5'],
};

/**
 * İdman meydançaları: hər biri bir "otaq" kimi işləyir: içinə girəndə
 * aşağıda oyunları görünür.
 */
function addCourts(defs, { group, box, colliders, goals, hoops }) {
  const out = [];
  const white = mat('#FFFFFF', { roughness: 0.5 });
  const metal = mat('#B0BEC5', { metalness: 0.6, roughness: 0.3 });
  const netMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  for (const def of defs) {
    const c = COURTS[def.id];
    if (!c) continue;
    const [cx, cz, w, d, color] = c;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(w + 2, d + 2), mat(color, { roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(cx, 0.02, cz);
    ground.receiveShadow = true;
    group.add(ground);
    outline(group, cx, cz, w, d);
    line(group, w, 0.12, cx, cz); // orta xətt
    if (def.id === 'futbol') {
      // Zolaqlı ot
      for (let k = 0; k < 6; k++) {
        const st = new THREE.Mesh(new THREE.PlaneGeometry(w, d / 12), mat('#43A047', { roughness: 1 }));
        st.rotation.x = -Math.PI / 2;
        st.position.set(cx, 0.025, cz - d / 2 + d / 24 + k * (d / 6));
        group.add(st);
      }
      const circle = new THREE.Mesh(new THREE.RingGeometry(3, 3.15, 40), LINE_MAT);
      circle.rotation.x = -Math.PI / 2;
      circle.position.set(cx, 0.035, cz);
      group.add(circle);
      for (const s of [-1, 1]) {
        const gz = cz + s * (d / 2);
        outline(group, cx, gz - s * 2.5, 10, 5);
        // Qapı: iki dirək + üst tir + tor
        for (const gx of [-2.5, 2.5]) box(0.15, 2.2, 0.15, cx + gx, 1.1, gz, white);
        box(5.15, 0.15, 0.15, cx, 2.2, gz, white, { collide: false });
        const net = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.2), netMat);
        net.position.set(cx, 1.1, gz + s * 0.9);
        group.add(net);
      }
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), mat('#FFFFFF'));
      ball.position.set(cx + 1, 0.22, cz + 3);
      ball.castShadow = true;
      ball.userData.pick = { name: 'Futbol topu', r: 0.22, kick: true };
      group.add(ball);
      goals.push({ x: cx, z: cz - d / 2, dir: -1 }, { x: cx, z: cz + d / 2, dir: 1 });
    } else if (def.id === 'basketbol') {
      const circle = new THREE.Mesh(new THREE.RingGeometry(1.8, 1.92, 32), LINE_MAT);
      circle.rotation.x = -Math.PI / 2;
      circle.position.set(cx, 0.035, cz);
      group.add(circle);
      for (const s of [-1, 1]) {
        const hz = cz + s * (d / 2 - 1);
        box(0.18, 3.0, 0.18, cx, 1.5, hz + s * 0.6, metal);
        box(1.8, 1.1, 0.08, cx, 3.2, hz + s * 0.35, white, { collide: false });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 20), mat('#FF5722'));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(cx, 3.0, hz);
        group.add(ring);
        hoops.push(new THREE.Vector3(cx, 3.0, hz));
        const key = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5), mat('#BF360C', { roughness: 1 }));
        key.rotation.x = -Math.PI / 2;
        key.position.set(cx, 0.028, cz + s * (d / 2 - 2.5));
        group.add(key);
      }
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), mat('#E65100'));
      ball.position.set(cx - 1, 0.24, cz + 1);
      ball.castShadow = true;
      ball.userData.pick = { name: 'Basketbol topu', r: 0.24 };
      group.add(ball);
    } else if (def.id === 'voleybol' || def.id === 'tennis') {
      const tennis = def.id === 'tennis';
      const h = tennis ? 0.95 : 2.4;
      for (const s of [-1, 1]) box(0.12, h + 0.1, 0.12, cx + s * (w / 2 + 0.4), (h + 0.1) / 2, cz, metal);
      const net = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.8, tennis ? 0.9 : 1.0), netMat);
      net.position.set(cx, h - (tennis ? 0.45 : 0.5), cz);
      group.add(net);
      box(w + 0.8, 0.07, 0.05, cx, h, cz, white, { collide: false });
      colliders.push({ minX: cx - w / 2 - 0.4, maxX: cx + w / 2 + 0.4, minZ: cz - 0.08, maxZ: cz + 0.08 });
      if (tennis) {
        line(group, 0.1, d, cx - w / 2 + 1.4, cz);
        line(group, 0.1, d, cx + w / 2 - 1.4, cz);
        line(group, 0.1, d / 2, cx, cz);
        const inner = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat('#1565C0', { roughness: 0.9 }));
        inner.rotation.x = -Math.PI / 2;
        inner.position.set(cx, 0.024, cz);
        group.add(inner);
      }
      const ball = new THREE.Mesh(new THREE.SphereGeometry(tennis ? 0.08 : 0.2, 12, 10), mat(tennis ? '#C6FF00' : '#FFF59D'));
      ball.position.set(cx + 1, tennis ? 0.08 : 0.2, cz + 3);
      ball.castShadow = true;
      ball.userData.pick = { name: tennis ? 'Tennis topu' : 'Voleybol topu', r: tennis ? 0.08 : 0.2 };
      group.add(ball);
    }
    // Lövhə
    const sign = sprite(`${def.emoji} ${def.title}`, { w: 900, h: 160, bg: def.color, fg: '#FFFFFF', font: 64 }, 4.2);
    sign.position.set(cx, 3.9, cz - d / 2 - 1.2);
    group.add(sign);
    out.push({
      def,
      kind: 'court',
      floor: 0,
      bounds: { minX: cx - w / 2 - 1, maxX: cx + w / 2 + 1, minZ: cz - d / 2 - 1, maxZ: cz + d / 2 + 1 },
      center: new THREE.Vector3(cx, 0, cz + d / 4),
      entry: new THREE.Vector3(cx + (cx < 0 ? w / 2 + 2 : -w / 2 - 2), 0, cz),
    });
  }
  return out;
}

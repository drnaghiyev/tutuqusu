import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Personaj seçimləri. Flutter tərəfi də eyni açarları işlədir.
export const DEFAULT_AVATAR = {
  skin: '#F1C27D',
  hair: 'short',
  hairColor: '#3B2219',
  shirt: '#42A5F5',
  pants: '#37474F',
  shoes: '#EF5350',
  accessory: 'none',
};

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.0, ...opts });

function hairMesh(style, color) {
  const g = new THREE.Group();
  const m = mat(color, { roughness: 0.9 });
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.315, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    m,
  );
  cap.rotation.x = -0.25;
  cap.position.set(0, 0.02, -0.02);
  if (style !== 'curly') g.add(cap);

  if (style === 'long') {
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.35, 4, 12), m);
    back.scale.set(1.1, 1, 0.55);
    back.position.set(0, -0.25, -0.15);
    g.add(back);
  } else if (style === 'ponytail') {
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), m);
    tail.position.set(0, 0.05, -0.36);
    const tail2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.2, 6, 12), m);
    tail2.position.set(0, -0.12, -0.42);
    tail2.rotation.x = 0.3;
    g.add(tail, tail2);
  } else if (style === 'buns') {
    for (const x of [-0.22, 0.22]) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), m);
      bun.position.set(x, 0.24, -0.05);
      g.add(bun);
    }
  } else if (style === 'curly') {
    const geo = new THREE.SphereGeometry(0.11, 12, 10);
    for (let i = 0; i < 26; i++) {
      const phi = Math.acos(1 - (i / 26) * 1.05);
      const theta = i * 2.4;
      const r = 0.3;
      const p = new THREE.Mesh(geo, m);
      p.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta) - 0.03,
      );
      if (p.position.z > 0.18 && p.position.y < 0.2) continue; // üzü açıq qalsın
      g.add(p);
    }
  } else if (style === 'spiky') {
    const geo = new THREE.ConeGeometry(0.07, 0.2, 8);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(geo, m);
      const a = (i / 9) * Math.PI - Math.PI / 2;
      s.position.set(Math.sin(a) * 0.18, 0.3, Math.cos(a) * 0.05 - 0.05);
      s.rotation.z = -Math.sin(a) * 0.6;
      g.add(s);
    }
  }
  return g;
}

function accessoryMesh(kind, cfg) {
  const g = new THREE.Group();
  if (kind === 'glasses') {
    const m = mat('#263238');
    for (const x of [-0.11, 0.11]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), m);
      ring.position.set(x, 0.05, 0.285);
      g.add(ring);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.015, 0.015), m);
    bridge.position.set(0, 0.06, 0.29);
    g.add(bridge);
  } else if (kind === 'cap') {
    const m = mat(cfg.shoes);
    const top = new THREE.Mesh(
      new THREE.SphereGeometry(0.325, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
      m,
    );
    top.position.y = 0.04;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 24, 1, false, -Math.PI / 2, Math.PI), m);
    brim.position.set(0, 0.12, 0.22);
    brim.scale.z = 1.3;
    g.add(top, brim);
  } else if (kind === 'bow') {
    const m = mat('#EC407A');
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 12), m);
      c.rotation.z = (s * Math.PI) / 2;
      c.position.set(0.16 + s * 0.07, 0.27, 0.05);
      g.add(c);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), m);
    knot.position.set(0.16, 0.27, 0.05);
    g.add(knot);
  } else if (kind === 'crown') {
    const m = mat('#FFD54F', { metalness: 0.4, roughness: 0.4 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20, 1, true), m);
    band.position.y = 0.3;
    g.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 6), m);
      t.position.set(Math.cos(a) * 0.19, 0.38, Math.sin(a) * 0.19);
      g.add(t);
    }
  }
  return g;
}

// ---------- Birləşdirmə: bir qrupun hərəkətsiz hissələri bir meşə ----------
// Bake opaque colours into local geometry, keeping each joint independent.
const solidParts = new THREE.MeshStandardMaterial({vertexColors:true, roughness:0.75});
function mergeInto(group) {
  const buckets = new Map();
  for (const o of [...group.children]) {
    if (!o.isMesh || o.userData.live) continue;
    const m = o.material;
    const k = m.isMeshStandardMaterial && !m.map && !m.transparent && !m.vertexColors &&
      m.side === THREE.FrontSide && !m.metalness && !m.emissive.getHex() ? solidParts : m;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(o);
  }
  for (const [material,list] of buckets) {
    if (list.length < 2) continue;
    const geos = list.map((o) => {
      o.updateMatrix();
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      if (material === solidParts) {
        const colors = new Float32Array(3 * g.attributes.position.count);
        for (let i=0; i<colors.length; i+=3) o.material.color.toArray(colors,i);
        g.setAttribute('color', new THREE.BufferAttribute(colors,3));
      }
      g.applyMatrix4(o.matrix);
      return g;
    });
    const geo = mergeGeometries(geos, false);
    if (!geo) continue;
    const m = new THREE.Mesh(geo, material);
    for (const o of list) {
      group.remove(o);
      o.geometry.dispose();
    }
    group.add(m);
  }
  return group;
}

const add = (g, geo, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);

/** Beş barmaqlı əl (bir meşə). Ovuc aşağı baxır, barmaqlar -y istiqamətində. */
function handGeo() {
  const parts = [];
  const palm = new THREE.BoxGeometry(0.085, 0.085, 0.04);
  palm.translate(0, -0.04, 0);
  parts.push(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.CapsuleGeometry(0.011, 0.045 + (i === 1 || i === 2 ? 0.01 : 0), 2, 5);
    f.translate(-0.03 + i * 0.02, -0.11, 0);
    parts.push(f);
  }
  const th = new THREE.CapsuleGeometry(0.012, 0.035, 2, 5);
  th.rotateZ(0.7);
  th.rotateY(-0.5);
  th.translate(0.052, -0.05, 0.018);
  parts.push(th);
  const geos = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    return n;
  });
  return mergeGeometries(geos, false);
}
let HAND = null;

/**
 * Personaj: oynaqlı qollar (çiyin, dirsək, barmaqlı əl), ayaqlar (bud, diz,
 * ayaqqabı), paltar növləri və çiyində çanta.
 * cfg.outfit: tshirt | shirt | jacket | dress | uniform | hoodie
 * cfg.bag: çantanın rəngi (yoxdursa çanta yoxdur)
 */
export function buildAvatar(input) {
  const cfg = { ...DEFAULT_AVATAR, ...(input || {}) };
  const outfit = cfg.outfit || 'tshirt';
  const root = new THREE.Group();
  const skin = mat(cfg.skin);
  const shirt = mat(cfg.shirt);
  const pants = mat(cfg.pants);
  const shoes = mat(cfg.shoes, { roughness: 0.5 });
  const sole = mat('#EEEEEE');
  const jacketM = mat(cfg.jacket || '#37474F');
  const sleeveM = outfit === 'jacket' || outfit === 'uniform' ? jacketM : shirt;
  const longSleeve = outfit !== 'tshirt' && outfit !== 'dress';
  if (!HAND) HAND = handGeo();

  // ---------- Ayaqlar: bud → diz → baldır, ayaqqabı ----------
  const legs = [];
  const knees = [];
  for (const x of [-0.11, 0.11]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.7, 0);
    const thighM = outfit === 'dress' ? skin : pants;
    add(hip, cap(0.088, 0.22), thighM, 0, -0.17, 0);
    const knee = new THREE.Group();
    knee.position.y = -0.34;
    add(knee, cap(0.075, 0.2), outfit === 'dress' ? mat('#FFFFFF') : pants, 0, -0.15, 0);
    add(knee, new THREE.BoxGeometry(0.15, 0.09, 0.25), shoes, 0, -0.3, 0.045);
    add(knee, new THREE.BoxGeometry(0.155, 0.03, 0.26), sole, 0, -0.345, 0.045);
    mergeInto(knee);
    mergeInto(hip);
    hip.add(knee);
    root.add(hip);
    legs.push(hip);
    knees.push(knee);
  }

  // ---------- Bədən (paltar, boyun, çanta) ----------
  const body = new THREE.Group();
  body.position.y = 0.98;
  const torso = add(body, cap(0.245, 0.3), outfit === 'jacket' || outfit === 'uniform' ? jacketM : shirt, 0, 0, 0);
  torso.scale.z = 0.72;
  add(body, new THREE.CylinderGeometry(0.075, 0.085, 0.14, 12), skin, 0, 0.36, 0);
  if (outfit === 'dress') {
    // Don: aşağı genişlənən ətək
    const skirt = add(body, new THREE.CylinderGeometry(0.22, 0.36, 0.38, 20, 1, true), shirt, 0, -0.33, 0);
    skirt.material = shirt.clone();
    skirt.material.side = THREE.DoubleSide;
    add(body, new THREE.TorusGeometry(0.2, 0.025, 6, 20), mat('#FFFFFF'), 0, -0.13, 0).rotation.x = Math.PI / 2;
  } else {
    add(body, new THREE.CylinderGeometry(0.235, 0.235, 0.08, 18), mat('#4E342E'), 0, -0.24, 0).scale.z = 0.74; // kəmər
  }
  if (outfit === 'shirt' || outfit === 'uniform') {
    // Yaxalıq
    for (const s of [-1, 1]) {
      const c = add(body, new THREE.BoxGeometry(0.11, 0.03, 0.07), mat('#FFFFFF'), s * 0.06, 0.29, 0.13);
      c.rotation.z = s * -0.5;
      c.rotation.y = s * 0.4;
    }
  }
  if (outfit === 'uniform') {
    // Forma: ağ köynək üstündən jilet və qalstuk
    add(body, new THREE.BoxGeometry(0.12, 0.36, 0.02), mat('#FFFFFF'), 0, 0.05, 0.172);
    const tie = add(body, new THREE.BoxGeometry(0.045, 0.24, 0.02), mat(cfg.tie || '#C62828'), 0, 0.1, 0.185);
    tie.rotation.z = 0.02;
  }
  if (outfit === 'jacket') {
    // Açıq gödəkçə: içdən köynək görünür, zəncir xətti
    add(body, new THREE.BoxGeometry(0.13, 0.42, 0.02), shirt, 0, 0.02, 0.172);
    for (const s of [-1, 1]) add(body, new THREE.BoxGeometry(0.012, 0.44, 0.03), mat('#B0BEC5'), s * 0.068, 0.02, 0.178);
  }
  if (outfit === 'hoodie') {
    const hood = add(body, new THREE.TorusGeometry(0.15, 0.06, 8, 18), shirt, 0, 0.3, -0.1);
    hood.rotation.x = 1.2;
    add(body, new THREE.BoxGeometry(0.22, 0.1, 0.02), shirt, 0, -0.12, 0.175);
    for (const s of [-1, 1]) add(body, new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), mat('#FFFFFF'), s * 0.05, 0.2, 0.18);
  }
  if (outfit === 'tshirt') {
    // Futbolkada şəkil (ulduz)
    const star = add(body, new THREE.CircleGeometry(0.07, 5), mat('#FFFFFF'), 0, 0.08, 0.178);
    star.rotation.z = Math.PI / 2;
  }
  let bagG = null;
  let strapG = null;
  if (cfg.bag) {
    // Arxada çanta və çiyinlərdən keçən qayışlar (oturanda çanta yerə qoyulur)
    bagG = new THREE.Group();
    strapG = new THREE.Group();
    const bagM = mat(cfg.bag);
    add(bagG, new THREE.BoxGeometry(0.34, 0.4, 0.16), bagM, 0, 0.02, -0.27);
    add(bagG, new THREE.BoxGeometry(0.3, 0.16, 0.05), mat('#FFFFFF', { roughness: 0.6 }), 0, -0.06, -0.36).material.color.lerp(new THREE.Color(cfg.bag), 0.6);
    add(bagG, new THREE.BoxGeometry(0.36, 0.06, 0.17), bagM, 0, 0.23, -0.27);
    const strapM = mat(new THREE.Color(cfg.bag).multiplyScalar(0.7));
    for (const s of [-1, 1]) {
      const st = add(strapG, new THREE.BoxGeometry(0.04, 0.5, 0.02), strapM, s * 0.12, 0.08, 0.17);
      st.rotation.x = -0.05;
      const top = add(strapG, new THREE.BoxGeometry(0.04, 0.025, 0.36), strapM, s * 0.12, 0.31, -0.03);
      top.rotation.x = 0.05;
    }
    mergeInto(bagG);
    mergeInto(strapG);
    body.add(bagG, strapG);
  }
  mergeInto(body);
  root.add(body);

  // ---------- Qollar: çiyin → dirsək → əl ----------
  const arms = [];
  const elbows = [];
  const hands = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.31, 1.2, 0);
    add(pivot, cap(0.068, 0.17), sleeveM, 0, -0.13, 0);
    add(pivot, new THREE.SphereGeometry(0.075, 10, 8), sleeveM, 0, 0, 0);
    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    add(elbow, cap(0.058, 0.16), longSleeve ? sleeveM : skin, 0, -0.12, 0);
    if (longSleeve) add(elbow, new THREE.CylinderGeometry(0.064, 0.064, 0.04, 10), outfit === 'jacket' ? jacketM : mat('#FFFFFF'), 0, -0.21, 0);
    const hand = new THREE.Group();
    hand.position.y = -0.25;
    const h = add(hand, HAND, skin, 0, 0, 0);
    h.rotation.y = s * Math.PI / 2; // ovuc bədənə baxır
    mergeInto(elbow);
    mergeInto(pivot);
    elbow.add(hand);
    pivot.add(elbow);
    pivot.rotation.z = s * 0.08;
    root.add(pivot);
    arms.push(pivot);
    elbows.push(elbow);
    hands.push(hand);
  }

  // ---------- Baş ----------
  const head = new THREE.Group();
  head.position.y = 1.6;
  const headIn = new THREE.Group();
  headIn.scale.setScalar(0.92);
  head.add(headIn);
  const skull = add(headIn, new THREE.SphereGeometry(0.3, 20, 14), skin);
  skull.scale.set(0.96, 1, 0.98);
  for (const s of [-1, 1]) add(headIn, new THREE.SphereGeometry(0.06, 10, 8), skin, s * 0.29, 0, 0).scale.set(0.5, 1, 0.8);
  add(headIn, new THREE.SphereGeometry(0.032, 10, 8), skin, 0, -0.01, 0.295);
  const white = mat('#FFFFFF', { roughness: 0.3 });
  const iris = mat(cfg.eyes || '#4E342E', { roughness: 0.3 });
  const dark = mat('#1B1B1B', { roughness: 0.3 });
  const shineM = mat('#FFFFFF', { emissive: '#FFFFFF', emissiveIntensity: 0.6 });
  for (const x of [-0.1, 0.1]) {
    add(headIn, new THREE.SphereGeometry(0.05, 14, 10), white, x, 0.05, 0.255).scale.z = 0.6;
    add(headIn, new THREE.SphereGeometry(0.032, 12, 8), iris, x, 0.048, 0.28).scale.z = 0.5;
    add(headIn, new THREE.SphereGeometry(0.017, 8, 6), dark, x, 0.048, 0.292);
    add(headIn, new THREE.SphereGeometry(0.008, 6, 4), shineM, x + 0.012, 0.062, 0.297);
    const brow = add(headIn, new THREE.BoxGeometry(0.075, 0.014, 0.015), mat(cfg.hairColor), x, 0.125, 0.27);
    brow.rotation.z = x > 0 ? -0.12 : 0.12;
  }
  const cheekM = mat('#F48FB1', { transparent: true, opacity: 0.5 });
  for (const x of [-0.17, 0.17]) {
    const cheek = add(headIn, new THREE.CircleGeometry(0.04, 16), cheekM, x, -0.05, 0.255);
    cheek.rotation.y = x * 1.6;
  }
  mergeInto(headIn);
  // Ağız: danışanda və yeyəndə açılıb-bağlanır
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.085, 0.268);
  const lip = add(mouth, new THREE.TorusGeometry(0.05, 0.012, 6, 16, Math.PI), mat('#B5534F'));
  lip.rotation.z = Math.PI;
  const inner = add(mouth, new THREE.SphereGeometry(0.035, 12, 8), mat('#6D2424'), 0, -0.01, -0.005);
  inner.scale.set(1.2, 0.05, 0.4);
  headIn.add(mouth);
  headIn.add(hairMesh(cfg.hair, cfg.hairColor));
  headIn.add(accessoryMesh(cfg.accessory, cfg));
  for (const c of headIn.children) if (c.isGroup && c !== mouth) mergeInto(c);
  root.add(head);

  // Kölgə ləkəsi
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 24),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  root.userData = { legs, knees, arms, elbows, hands, head, body, mouth: inner, phase: 0, cfg, bagG, strapG, bagDown: false };
  return root;
}

/** Ağzı aç (0..1): danışanda, yeyəndə. */
export function setMouth(avatar, k) {
  const m = avatar.userData.mouth;
  if (m) m.scale.y = 0.05 + k * 0.9;
}

/** Əl verib görüşmək: sağ əl irəli, yuxarı-aşağı silkələnir. */
export function shakeAvatar(avatar, t) {
  const u = avatar.userData;
  u.arms[1].rotation.x = -1.0 + Math.sin(t * 16) * 0.12;
  u.arms[1].rotation.z = -0.25;
  u.elbows[1].rotation.x = -0.35;
}

/** Yemək: əl dirsəkdən bükülüb ağıza gedir (k: 0 aşağı, 1 ağızda). */
export function eatArm(avatar, k) {
  const u = avatar.userData;
  // Çiyin irəli-içəri, dirsək bükülür: əl çənəyə, ağıza çatır
  u.arms[1].rotation.x = -0.3 - k * 1.15;
  u.arms[1].rotation.y = -k * 0.75;
  u.arms[1].rotation.z = -0.1 - k * 0.05;
  u.elbows[1].rotation.x = -0.5 - k * 1.25;
  u.hands[1].rotation.x = -k * 0.2;
}

/** Qolları və ayaqları normal vəziyyətə qaytar. */
export function relaxAvatar(avatar) {
  const u = avatar.userData;
  for (const e of u.elbows || []) e.rotation.x = 0;
  for (const k of u.knees || []) k.rotation.x = 0;
  for (const h of u.hands || []) h.rotation.x = 0;
  for (const a of u.arms || []) a.rotation.y = 0;
}

/** Yeriş və dayanma animasiyası. speed: 0..1 */
export function animateAvatar(avatar, dt, speed, t) {
  const u = avatar.userData;
  if (speed > 0.05) {
    u.phase += dt * 9 * Math.max(0.5, speed);
    const s = Math.sin(u.phase) * 0.7 * Math.min(1, speed + 0.3);
    u.legs[0].rotation.x = s;
    u.legs[1].rotation.x = -s;
    u.arms[0].rotation.x = -s * 0.8;
    u.arms[1].rotation.x = s * 0.8;
    // Diz arxaya bükülür, dirsək bir az bükük qalır
    if (u.knees) {
      u.knees[0].rotation.x = Math.max(0, -s) * 1.1 + 0.05;
      u.knees[1].rotation.x = Math.max(0, s) * 1.1 + 0.05;
      u.elbows[0].rotation.x = -0.35 - Math.max(0, s) * 0.3;
      u.elbows[1].rotation.x = -0.35 - Math.max(0, -s) * 0.3;
    }
    u.body.position.y = 0.98 - (u.drop || 0) + Math.abs(Math.cos(u.phase)) * 0.04;
    u.head.position.y = 1.6 - (u.drop || 0) + Math.abs(Math.cos(u.phase)) * 0.04;
  } else {
    for (const p of [...u.legs, ...u.arms, ...(u.knees || []), ...(u.elbows || [])]) p.rotation.x *= 0.8;
    u.body.position.y = 0.98 - (u.drop || 0) + Math.sin(t * 2) * 0.01;
    u.head.position.y = 1.6 - (u.drop || 0) + Math.sin(t * 2) * 0.012;
    u.head.rotation.z = Math.sin(t * 0.9) * 0.04;
  }
}

/** Əl yelləmə (salamlaşma). */
export function waveAvatar(avatar, t) {
  const arm = avatar.userData.arms[1];
  arm.rotation.z = 2.6 + Math.sin(t * 10) * 0.35;
}

export function resetWave(avatar) {
  avatar.userData.arms[1].rotation.z = 0.08;
}

/** Danışarkən əl hərəkətləri (izah edən kimi). Hər kadrda animateAvatar-dan sonra çağırılır. */
export function talkAvatar(avatar, t, k = 0) {
  const u = avatar.userData;
  u.talking = true;
  const a = t * 3.1 + k;
  u.arms[0].rotation.x = -0.55 - Math.sin(a) * 0.35;
  u.arms[1].rotation.x = -0.45 - Math.sin(a * 1.3 + 1.2) * 0.4;
  u.arms[0].rotation.z = -0.25 - Math.max(0, Math.sin(a * 0.7)) * 0.3;
  u.arms[1].rotation.z = 0.25 + Math.max(0, Math.sin(a * 0.8 + 2)) * 0.3;
  u.head.rotation.x = Math.sin(a * 1.7) * 0.06;
  if (u.elbows) {
    u.elbows[0].rotation.x = -0.5 - Math.sin(a * 0.9) * 0.3;
    u.elbows[1].rotation.x = -0.5 - Math.sin(a * 1.1 + 1) * 0.3;
  }
  setMouth(avatar, Math.abs(Math.sin(t * 11 + k)) * 0.8);
}

/** Danışıq hərəkətindən sonra qolları normala qaytar. */
export function stopTalk(avatar) {
  const u = avatar.userData;
  if (!u.talking) return;
  u.talking = false;
  u.arms[0].rotation.z = -0.08;
  u.arms[1].rotation.z = 0.08;
  u.head.rotation.x = 0;
  setMouth(avatar, 0);
}

/** Çantanı çiyindən çıxarıb yerə (partanın yanına) qoyur. */
export function bagDown(avatar, parent, x, y, z, rotY) {
  const u = avatar.userData;
  if (!u.bagG || u.bagDown) return;
  u.bagDown = true;
  u.strapG.visible = false;
  const sc = new THREE.Vector3();
  u.body.getWorldScale(sc);
  parent.add(u.bagG);
  u.bagG.scale.copy(sc);
  u.bagG.rotation.set(0, rotY, 0);
  // Çantanın mərkəzi gövdəyə görə arxadadır: yerə düz otursun
  const off = new THREE.Vector3(0, 0, 0.27 * sc.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  u.bagG.position.set(x + off.x, y + 0.18 * sc.y, z + off.z);
}
/** Çantanı yenə çiyinə taxır. */
export function bagUp(avatar) {
  const u = avatar.userData;
  if (!u.bagG || !u.bagDown) return;
  u.bagDown = false;
  u.body.add(u.bagG);
  u.bagG.position.set(0, 0, 0);
  u.bagG.rotation.set(0, 0, 0);
  u.bagG.scale.set(1, 1, 1);
  u.strapG.visible = true;
}
